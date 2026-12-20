'use strict';

/**
 * Answers to the common questions, written from triage results already in the database.
 * No AI call, so they are instant and use no tokens.
 */
const INTENTS = [
  ['summary',    /^(please )?(summari[sz]e|sum up|recap)( (my|the))?( (day|today|inbox|emails?|mail))?( for)?( today)?$/],
  ['urgent',     /^(what|which|show|list|any)?( me)?( are| is)?( my| the)? ?urgent (emails?|messages?|mail)$/],
  ['meetings',   /^(when is|what is|whats)( my)? next meeting$/],
  ['priorities', /^what should i (do|focus on|handle|work on)( first)?( today)?$/],
  ['inbox',      /^inbox (status|summary|overview)$/]
];

/** Only exact, whole-message matches; anything more specific goes to the AI */
function matchIntent(message) {
  const m = message.toLowerCase().replace(/['’?.!]/g, '').replace(/\s+/g, ' ').trim();
  return INTENTS.find(([, re]) => re.test(m))?.[0] || null;
}

const line = e => `• P${e.triage_priority} ${e.from_name || e.from_address}: ${e.triage_summary || e.subject || '(no subject)'}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function section(title, emails, max = 5) {
  if (!emails.length) return '';
  const more = emails.length > max ? `\n  …and ${emails.length - max} more` : '';
  return `${title} (${emails.length})\n${emails.slice(0, max).map(line).join('\n')}${more}`;
}

/** `emails` sorted by priority; `events` sorted by start time */
function buildDigest(intent, { emails, events, stats, timezone }) {
  const time = d => new Date(d).toLocaleString('en-IN', { timeZone: timezone, weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const day  = d => new Date(d).toLocaleDateString('en-CA', { timeZone: timezone });
  const event = e => `• ${time(e.start_time)}: ${e.title}`;

  const urgent = emails.filter(e => e.triage_label === 'urgent');
  const rest   = emails.filter(e => e.triage_label !== 'urgent');
  const reply  = rest.filter(e => e.requires_response);
  const bulk   = rest.filter(e => ['newsletter', 'spam'].includes(e.triage_label));
  const fyi    = rest.filter(e => !reply.includes(e) && !bulk.includes(e));
  const waiting = Number(stats.pending) ? `${plural(Number(stats.pending), 'email')} still waiting for AI triage.` : '';
  const join = parts => parts.filter(Boolean).join('\n\n');

  if (intent === 'urgent') return section('Urgent', urgent, 10) || 'Nothing urgent in your inbox.';
  if (intent === 'meetings') return events.length ? `Next up:\n${events.slice(0, 3).map(event).join('\n')}` : 'No meetings in the next 7 days.';
  if (intent === 'inbox') {
    return join([
      `${plural(Number(stats.total_emails) || 0, 'email')}: ${urgent.length} urgent, ${reply.length} more waiting for your reply, ${bulk.length} newsletters or spam.`,
      waiting
    ]);
  }
  if (intent === 'priorities') {
    const top = emails.filter(e => !bulk.includes(e)).slice(0, 3);
    if (!top.length) return 'Nothing needs your attention right now.';
    return `Start here:\n${top.map((e, i) => `${i + 1}. ${e.from_name || e.from_address}: ${e.triage_summary || e.subject}\n   Why: ${(e.priority_reasons || []).join(', ') || 'highest priority'}`).join('\n')}`;
  }

  const today = events.filter(e => day(e.start_time) === day(new Date()));
  return join([
    section('Urgent', urgent),
    section('Needs a reply', reply),
    section('Other mail', fyi, 4),
    bulk.length ? `${plural(bulk.length, 'newsletter or spam email')} you can skip.` : '',
    today.length ? `Today's meetings\n${today.map(event).join('\n')}` : 'No more meetings today.',
    waiting
  ]);
}

module.exports = { matchIntent, buildDigest };
