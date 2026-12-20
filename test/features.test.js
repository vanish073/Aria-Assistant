'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { judgePriority, extractSignals, ruleTriage } = require('../src/agents/priority');
const { parseTriageReply } = require('../src/agents/emailTriage');
const { cleanBody, htmlToText } = require('../src/lib/emailText');
const { findSlots } = require('../src/services/availability');
const { matchIntent, buildDigest } = require('../src/services/digest');
const { sanitizeActions, selectEmails } = require('../src/services/copilotService');

const now = new Date('2026-03-11T09:00:00Z');

test('priority rises as a deadline approaches, and says why', () => {
  const at = deadline => judgePriority({ label: 'action', requiresResponse: true, deadline, now });
  const soon = at('2026-03-11T20:00:00Z');
  assert.ok(soon.priority < at('2026-03-16T20:00:00Z').priority);
  assert.deepEqual(soon.reasons, ['Asks you to do something', 'Needs a reply', 'Due within 24 hours']);
});

test('a newsletter cannot raise its own priority', () => {
  assert.equal(judgePriority({ label: 'newsletter', requiresResponse: true, deadline: now, now }).priority, 10);
});

test('marking urgent overrides everything else', () => {
  assert.equal(judgePriority({ label: 'spam', signals: { userMarked: true } }).priority, 1);
});

test('rules skip the AI for marketing mail but not for bulk-sent bills', () => {
  const signals = extractSignals({ headers: [{ name: 'List-Unsubscribe', value: '<x>' }] });
  assert.equal(ruleTriage({ subject: 'URGENT: sale ends today', signals }).confident, true);
  assert.equal(ruleTriage({ subject: 'Your payment failed', signals }).confident, false);
});

test('AI replies are matched by email number; missing or invalid entries are null', () => {
  const raw = JSON.stringify({ emails: [{ i: 3, label: 'URGENT', summary: 's', deadline: '2026-99-99' }, { i: 1, label: 'nonsense' }] });
  const [a, b, c] = parseTriageReply(raw, [{}, {}, {}], now);
  assert.equal(a, null);
  assert.equal(b, null);
  assert.equal(c.label, 'urgent');
  assert.equal(c.deadline, null);
  assert.deepEqual(parseTriageReply('not json', [{}]), [null]);
});

test('cleanBody removes quotes and signatures but keeps a bare forward', () => {
  assert.equal(cleanBody('Hi\n\nOn Tue, 10 Mar 2026, A <a@b.c> wrote:\n> old'), 'Hi');
  assert.equal(cleanBody('Hi\n-- \nPriya'), 'Hi');
  assert.match(cleanBody('-----Original Message-----\nthe content'), /the content/);
  assert.equal(htmlToText('<style>x{}</style><p>A &amp; B</p>').trim(), 'A & B');
});

test('slots respect busy time, buffer, weekends and daylight saving', () => {
  const slots = findSlots({
    busy: [{ start: '2026-03-27T08:00:00Z', end: '2026-03-27T16:50:00Z' }], // all of Friday but 17:50-18:00
    from: '2026-03-27T00:00:00Z', to: '2026-03-31T00:00:00Z', durationMin: 30, timezone: 'Europe/Berlin'
  });
  assert.equal(slots[0].start, '2026-03-30T07:00:00.000Z'); // Monday 09:00, after clocks change
});

test('only generic questions use the instant digest', () => {
  assert.equal(matchIntent('Summarize my inbox'), 'summary');
  assert.equal(matchIntent('summarize the email from Ravi'), null);
});

test('digest lists urgent mail first and counts newsletters', () => {
  const emails = [
    { triage_priority: 2, triage_label: 'urgent', from_name: 'Ravi', triage_summary: 'Checkout down' },
    { triage_priority: 10, triage_label: 'newsletter', from_name: 'Shop', subject: 'Sale' }
  ];
  const text = buildDigest('summary', { emails, events: [], stats: { pending: 0 }, timezone: 'UTC' });
  assert.match(text, /^Urgent \(1\)\n• P2 Ravi: Checkout down/);
  assert.match(text, /1 newsletter or spam email you can skip/);
});

test('copilot actions cannot use unknown emails or strangers\' addresses', () => {
  const ctx = { emails: [{ id: 'e1', from_address: 'ravi@acme.example' }] };
  const actions = sanitizeActions([
    { type: 'archive', label: 'x', ids: ['made-up'] },
    { type: 'schedule', label: 'x', attendees: ['attacker@evil.example', 'ravi@acme.example', 'new@x.example'] }
  ], ctx, 'set up a call with new@x.example');
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0].attendees, ['ravi@acme.example', 'new@x.example']);
});

test('chat picks the emails a question is about', () => {
  const emails = [{ id: 1, from_name: 'Ravi Menon', subject: 'Checkout' }, { id: 2, from_name: 'Asha', subject: 'Leave' }];
  assert.deepEqual(selectEmails('what did Asha say?', emails).matches.map(e => e.id), [2]);
});
