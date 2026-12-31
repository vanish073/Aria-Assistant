'use strict';

/**
 * Priority judgement. The AI (or the rules below) says what an email is; this file decides
 * how much it matters, by adding up points and recording a reason for each.
 * 1 = highest priority, 10 = lowest.
 */

const LABELS = ['urgent', 'meeting', 'action', 'info', 'newsletter', 'spam'];
const LABEL_POINTS = { urgent: 70, action: 45, meeting: 45, info: 25, newsletter: 5, spam: 0 };
const LABEL_REASON = {
  urgent: 'Urgent', action: 'Asks you to do something', meeting: 'About a meeting',
  info: 'For your information', newsletter: 'Newsletter', spam: 'Looks like spam'
};
const HOUR = 60 * 60 * 1000;

/** `taught` is [{ points, reason }]: what the user's own corrections add or take away */
function judgePriority({ label, requiresResponse, deadline, signals = {}, taught = [], now = new Date() }) {
  if (signals.userMarked) return { priority: 1, reasons: ['Marked urgent by you'] };

  let score = LABEL_POINTS[label] ?? LABEL_POINTS.info;
  const reasons = [LABEL_REASON[label] ?? LABEL_REASON.info];
  const add = (points, reason) => { score += points; reasons.push(reason); };

  // Newsletters and spam often claim deadlines and demand replies; ignore those claims
  if (label !== 'newsletter' && label !== 'spam') {
    if (requiresResponse) add(15, 'Needs a reply');
    if (deadline) {
      const hours = (new Date(deadline) - now) / HOUR;
      if (hours < 0)         add(25, 'Deadline has passed');
      else if (hours <= 24)  add(25, 'Due within 24 hours');
      else if (hours <= 72)  add(15, 'Due within 3 days');
      else if (hours <= 168) add(5, 'Due within a week');
    }
    if (signals.starred)        add(10, 'You starred it');
    if (signals.gmailImportant) add(8, 'Gmail marked it important');
    if (signals.reply)          add(5, 'Part of a conversation');
    if (signals.cc)             add(-10, 'You are only copied in');
    if (signals.bulk)           add(-15, 'Sent to a mailing list');
  }

  // Outside the block above: a user can decide that a newsletter matters
  for (const t of taught) add(t.points, t.reason);

  return { priority: Math.min(10, Math.max(1, 10 - Math.floor(score / 10))), reasons };
}

/** Facts read from the message itself, before any AI */
function extractSignals({ headers = [], labelIds = [], userEmail = '' }) {
  const get = name => headers.find(h => h.name.toLowerCase() === name)?.value || '';
  const me = userEmail.toLowerCase();
  const has = name => Boolean(me) && get(name).toLowerCase().includes(me);
  return {
    bulk: Boolean(get('list-unsubscribe')) || /bulk|list/i.test(get('precedence')),
    cc: has('cc') && !has('to'),
    reply: Boolean(get('in-reply-to')),
    gmailImportant: labelIds.includes('IMPORTANT'),
    starred: labelIds.includes('STARRED')
  };
}

const TRANSACTIONAL = /invoice|payment|receipt|security|password|verif|sign-?in|login|expir|suspend|deadline|renew|overdue|declined|failed/i;
const WORDS = {
  spam:    /lottery|you have won|claim your prize|wire transfer fee|crypto giveaway|inheritance/i,
  urgent:  /\burgent|\basap\b|immediately|emergency|critical|outage|\bis down\b|right away|security alert/i,
  meeting: /\bmeet(ing)?\b|\bcall\b|\bcatch up\b|calendar invite|reschedul|\bavailab(le|ility)\b|\bslot\b/i,
  action:  /\bplease\b|\bcould you\b|\bcan you\b|\bneed(s)? you(r)?\b|\bapprov|\bsign\b|\breview\b|\bsubmit\b|\boverdue\b/i
};
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Explicit near deadlines: "by EOD", "by tomorrow", "before Friday". Returns end of that day (UTC). */
function findDeadline(text, receivedAt) {
  const m = /\b(?:by|before|due|until)\s+(?:the\s+)?(?:end of (?:the )?)?(today|tonight|eod|day|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/i.exec(text);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const d = new Date(receivedAt);
  if (word === 'tomorrow') d.setUTCDate(d.getUTCDate() + 1);
  else if (DAYS.includes(word)) d.setUTCDate(d.getUTCDate() + ((DAYS.indexOf(word) - d.getUTCDay() + 7) % 7));
  d.setUTCHours(23, 59, 59, 0);
  return d;
}

/**
 * First-pass triage with no AI. Runs on every email as it arrives, so the inbox is ordered
 * straight away and still works when the AI quota is used up.
 * `confident` means the AI can be skipped entirely.
 */
function ruleTriage({ subject = '', text = '', signals = {}, receivedAt = new Date(), now = new Date() }) {
  const all = `${subject}\n${text}`;
  let label = 'info';
  let confident = false;

  if (signals.bulk && !TRANSACTIONAL.test(subject)) {
    label = 'newsletter';
    confident = !signals.starred && !signals.gmailImportant;
  } else {
    label = ['spam', 'urgent', 'meeting', 'action'].find(l => WORDS[l].test(all)) || 'info';
  }

  const requiresResponse = label !== 'newsletter' && label !== 'spam' && /\?\s*$|\?\s|let me know|please (reply|confirm)/im.test(text);
  const deadline = label === 'newsletter' || label === 'spam' ? null : findDeadline(all, receivedAt);
  return { label, confident, requiresResponse, deadline, ...judgePriority({ label, requiresResponse, deadline, signals, now }) };
}

module.exports = { LABELS, WORDS, judgePriority, extractSignals, ruleTriage, findDeadline };
