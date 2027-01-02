'use strict';
const { query } = require('../db/postgres');
const { LABELS, judgePriority } = require('../agents/priority');

/**
 * Teach Aria. A correction becomes a rule the user can read, preview and remove:
 * a number of points added to every email from a sender, a company or of one kind.
 * 10 points move an email by one priority level.
 */
const STEP = 30, MAX = 60;
const PUBLIC_DOMAINS = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'yahoo.co.in', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'rediffmail.com']);

const domainOf = address => (address || '').toLowerCase().split('@')[1] || '';

function ruleMatches(rule, email) {
  if (rule.scope === 'sender') return (email.from_address || '').toLowerCase() === rule.value;
  if (rule.scope === 'domain') return domainOf(email.from_address) === rule.value;
  return email.triage_label === rule.value;
}

const describe = ({ scope, value, points }) => {
  const who = scope === 'sender' ? `mail from ${value}` : scope === 'domain' ? `mail from anyone at ${value}` : `${value} mail`;
  return `You said ${who} matters ${points > 0 ? 'more' : 'less'}`;
};

const scoreWith = (email, rules, now) => judgePriority({
  label: email.triage_label, requiresResponse: email.requires_response, deadline: email.deadline, signals: email.signals || {},
  taught: rules.filter(r => ruleMatches(r, email)).map(r => ({ points: r.points, reason: describe(r) })), now
});

function validRule(scope, value) {
  if (typeof value !== 'string' || value.length > 254) return null;
  const v = value.trim().toLowerCase();
  if (scope === 'sender') return /^[^\s@]+@[^\s@]+$/.test(v) ? v : null;
  if (scope === 'domain') return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) && !PUBLIC_DOMAINS.has(v) ? v : null;
  if (scope === 'label') return LABELS.includes(v) ? v : null;
  return null;
}

/** What "more" or "less" important would do, without saving anything */
function previewRule({ rules, emails, scope, value, direction, now = new Date() }) {
  const previous = rules.find(r => r.scope === scope && r.value === value)?.points || 0;
  const points = Math.max(-MAX, Math.min(MAX, previous + (direction === 'more' ? STEP : -STEP)));
  const others = rules.filter(r => !(r.scope === scope && r.value === value));
  const after = points ? [...others, { scope, value, points }] : others;
  const changes = emails
    .filter(e => ruleMatches({ scope, value }, e))
    .map(e => ({ id: e.id, subject: e.subject, from: scoreWith(e, rules, now).priority, to: scoreWith(e, after, now).priority }))
    .filter(c => c.from !== c.to);
  return { scope, value, previous, points, changes };
}

const getRules = async userId =>
  (await query('SELECT id, scope, value, points, created_at FROM priority_rules WHERE user_id = $1 ORDER BY created_at DESC', [userId])).rows;

const getOpenEmails = async userId =>
  (await query(
    `SELECT id, subject, from_address, triage_label, requires_response, deadline, signals, triage_priority, priority_reasons
     FROM emails WHERE user_id = $1 AND status NOT IN ('archived', 'actioned')`, [userId])).rows;

/**
 * Re-score every open email. Run after a sync, after AI triage and when a rule changes, so this
 * is the one place where rules and approaching deadlines take effect.
 */
async function rescore(userId) {
  const [rules, emails] = await Promise.all([getRules(userId), getOpenEmails(userId)]);
  let changed = 0;
  for (const e of emails) {
    const { priority, reasons } = scoreWith(e, rules);
    if (priority === e.triage_priority && JSON.stringify(reasons) === JSON.stringify(e.priority_reasons)) continue;
    await query('UPDATE emails SET triage_priority = $1, priority_reasons = $2 WHERE id = $3', [priority, JSON.stringify(reasons), e.id]);
    changed++;
  }
  return changed;
}

/** Set a rule to an exact number of points; 0 removes it. Returns the old value so it can be undone. */
async function setRule(userId, scope, value, points) {
  const previous = (await getRules(userId)).find(r => r.scope === scope && r.value === value)?.points || 0;
  if (points) {
    await query(
      `INSERT INTO priority_rules (user_id, scope, value, points) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, scope, value) DO UPDATE SET points = EXCLUDED.points`, [userId, scope, value, points]);
  } else {
    await query('DELETE FROM priority_rules WHERE user_id = $1 AND scope = $2 AND value = $3', [userId, scope, value]);
  }
  return { previous, changed: await rescore(userId) };
}

module.exports = { previewRule, ruleMatches, validRule, describe, getRules, getOpenEmails, setRule, rescore, MAX };
