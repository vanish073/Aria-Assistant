'use strict';
const { WORDS, findDeadline } = require('./priority');

/** The line of an email that most shows what it wants, copied exactly, or null */
function keyLine(email, text) {
  if (['newsletter', 'spam'].includes(email.triage_label)) return null;
  const lines = (text || '').split(/\n+|(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length >= 12 && s.length <= 280);
  const cue = WORDS[email.triage_label];
  const score = s =>
    (findDeadline(s, email.received_at || new Date()) ? 4 : 0) + (cue?.test(s) ? 3 : 0) + (/\?$/.test(s) ? 2 : 0);
  let best = null, top = 1;
  for (const s of lines) if (score(s) > top) { best = s; top = score(s); }
  return best;
}

module.exports = { keyLine };
