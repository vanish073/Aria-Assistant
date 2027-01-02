'use strict';

/**
 * Finds promises ("I'll send it by Friday") with rules that run on this server.
 * Nothing here is sent to an AI service. It only reports clear, first-person commitments,
 * so it misses some on purpose rather than filling the list with guesses.
 */
const VERBS = 'send|share|get|give|reply|respond|revert|call|ring|check|confirm|review|finish|complete|update|forward|prepare|book|schedule|arrange|set up|fix|look|follow|pay|sign|submit|deliver|provide|let you know|have|come back|draft|write|make|pass|bring|upload|add|introduce|circle back|take care|handle|sort|email|ping|post|transfer|return|process|resolve|do';
const ADVERBS = "(?:also |then |just |definitely |certainly |surely |personally |gladly |try to |try and |make sure to |be sure to |quickly )*";
const COMMIT = new RegExp(`(?:\\b(?:i|we)(?:'ll| will| shall|'m going to| am going to|'re going to| are going to)\\s+${ADVERBS}(?:${VERBS})\\b)|(?:^(?:ok(?:ay)?,? |sure,? |yes,? |thanks,? )?will ${ADVERBS}(?:${VERBS})\\b)|(?:\\blet me (?:check|send|get back|find out|confirm|look into)\\b)`, 'i');
const NOT_A_PROMISE = /\?\s*$|\bif (?:i|we|you|that|it|there)\b|\bunless\b|\b(?:will|shall) (?:not|never)\b|\bonce you\b|\bi(?:'ll| will) have to\b|\bwe(?:'ll| will) have to\b/i;
const AUTOMATED = /no-?reply|do-?not-?reply|notif|mailer|daemon|bounce|newsletter|marketing|^(?:support|info|billing|team|hello|news|updates?|alerts?|accounts?|security|service|orders?|care|help)@/i;

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = `(${MONTHS.join('|')})[a-z]*`;

/** The day a sentence commits to, as the end of that day in UTC (how deadlines are stored) */
function findDue(sentence, madeAt) {
  const s = sentence.toLowerCase();
  const d = new Date(madeAt);
  const inDays = n => { d.setUTCDate(d.getUTCDate() + n); d.setUTCHours(23, 59, 59, 0); return d; };
  const onDate = (day, month) => {
    if (day < 1 || day > 31) return null;
    const year = d.getUTCFullYear();
    let at = new Date(Date.UTC(year, month, day, 23, 59, 59));
    if (at < new Date(madeAt)) at = new Date(Date.UTC(year + 1, month, day, 23, 59, 59));
    return at.getUTCDate() === day ? at : null;
  };
  let m;
  if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b`).exec(s))) return onDate(+m[1], MONTHS.indexOf(m[2]));
  if ((m = new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(s))) return onDate(+m[2], MONTHS.indexOf(m[1]));
  if (/\btomorrow\b/.test(s)) return inDays(1);
  if (/\b(?:today|tonight|eod|end of (?:the )?day|this (?:morning|afternoon|evening))\b/.test(s)) return inDays(0);
  if ((m = /\b(?:in|within) (?:the next )?(\d{1,2}|a|one|two|three|couple of|a couple of) (day|week)s?\b/.exec(s))) {
    const n = { a: 1, one: 1, two: 2, three: 3, 'couple of': 2, 'a couple of': 2 }[m[1]] ?? +m[1];
    return inDays(n * (m[2] === 'week' ? 7 : 1));
  }
  if ((m = new RegExp(`\\b(next )?(${DAYS.join('|')})\\b`).exec(s))) {
    const ahead = (DAYS.indexOf(m[2]) - d.getUTCDay() + 7) % 7 || 7;
    return inDays(ahead + (m[1] && ahead < 7 && DAYS.indexOf(m[2]) > d.getUTCDay() && d.getUTCDay() !== 0 ? 7 : 0));
  }
  const toFriday = (5 - d.getUTCDay() + 7) % 7;
  if (/\bnext week\b/.test(s)) return inDays(d.getUTCDay() === 0 ? 5 : toFriday + (d.getUTCDay() === 6 ? 0 : 7));
  if (/\b(?:this week|end of (?:the )?week|eow)\b/.test(s)) return inDays(toFriday);
  return null;
}

/** `text` must already have quoted replies and signatures removed */
function extractPromises(text, madeAt, max = 3) {
  const found = [];
  for (const raw of (text || '').split(/\n+|(?<=[.!?])\s+/)) {
    const quote = raw.trim();
    const plain = quote.replace(/[’‘]/g, "'");
    if (quote.length < 8 || quote.length > 300) continue;
    if (!COMMIT.test(plain) || NOT_A_PROMISE.test(plain)) continue;
    if (found.some(f => f.quote === quote)) continue;
    found.push({ quote, due: findDue(plain, madeAt) });
    if (found.length === max) break;
  }
  return found;
}

const isAutomated = address => AUTOMATED.test(address || '');

module.exports = { extractPromises, findDue, isAutomated };
