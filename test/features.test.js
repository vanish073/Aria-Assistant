'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { judgePriority, extractSignals, ruleTriage } = require('../src/agents/priority');
const { parseTriageReply } = require('../src/agents/emailTriage');
const { cleanBody, htmlToText } = require('../src/lib/emailText');
const { findSlots, searchWindow } = require('../src/services/availability');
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

// ── Fit my day, promises and teaching ─────────────────────────────
const { planDay, fitNow, buildTasks } = require('../src/services/planner');
const { extractPromises, findDue, isAutomated } = require('../src/agents/promises');
const { previewRule, validRule } = require('../src/services/teachService');
const { keyLine } = require('../src/agents/evidence');

const task = (id, priority, minutes) => ({ kind: 'email', id, title: id, priority, minutes, due: null });

test('fit now takes the most important tasks that fit, and stops at the next meeting', () => {
  const tasks = [task('a', 1, 10), task('b', 2, 20), task('c', 3, 5)];
  const free = fitNow({ tasks, events: [], minutes: 25, now });
  assert.deepEqual(free.items.map(i => i.id), ['a', 'c']);
  const soon = [{ title: 'Review', start_time: '2026-03-11T09:12:00Z', end_time: '2026-03-11T10:00:00Z' }];
  const cut = fitNow({ tasks, events: soon, minutes: 25, now });
  assert.deepEqual([cut.available, cut.used, cut.cutShortBy.title], [12, 10, 'Review']);
  assert.equal(fitNow({ tasks, events: soon, minutes: 25, now: new Date('2026-03-11T09:30:00Z') }).items.length, 0);
});

test('the day plan never overlaps a meeting, leaves working hours or loses a task', () => {
  let seed = 7;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 2000; run++) {
    const at = new Date(Date.UTC(2026, 2, 9 + rnd(7), rnd(24), rnd(60)));
    const events = Array.from({ length: rnd(12) }, () => {
      const s = Date.UTC(2026, 2, 9 + rnd(9), rnd(24), rnd(12) * 5);
      return { title: 'm', start_time: new Date(s), end_time: new Date(s + (1 + rnd(24)) * 5 * 60000) };
    });
    const tasks = Array.from({ length: rnd(25) }, (_, i) => task(`t${i}`, 1 + rnd(7), [3, 5, 8, 10, 15, 20, 25][rnd(7)]));
    const plan = planDay({ tasks, events, now: at, timezone: 'Asia/Kolkata' });
    assert.equal(plan.tasks.length + plan.later.length, tasks.length);
    const spans = plan.tasks.map(t => [+new Date(t.start), +new Date(t.end)]);
    for (const [i, [s, e]] of spans.entries()) {
      assert.ok(s >= +at && s >= +new Date(plan.workStart) && e <= +new Date(plan.workEnd));
      assert.ok(i === 0 || s >= spans[i - 1][1]);
      assert.ok(events.every(v => e <= +v.start_time || s >= +v.end_time));
    }
  }
});

test('an all-day event does not block the day, and a Sunday plans Monday', () => {
  const plan = planDay({
    tasks: [task('a', 1, 10)], now: new Date('2026-03-08T10:00:00Z'), timezone: 'UTC',
    events: [{ title: 'Holi', start_time: '2026-03-09T00:00:00Z', end_time: '2026-03-10T00:00:00Z' }]
  });
  assert.deepEqual([plan.date, plan.isToday, plan.allDay, plan.tasks.length], ['2026-03-09', false, ['Holi'], 1]);
});

test('promises due soon and overdue replies become tasks; newsletters never do', () => {
  const p = (direction, due) => ({ id: direction + due, direction, due: `${due}T23:59:59Z`, person_name: 'P', quote: 'q' });
  const tasks = buildTasks({
    today: '2026-03-11', emails: [{ id: 'n', triage_label: 'newsletter', triage_priority: 1 }],
    promises: [p('mine', '2026-03-11'), p('mine', '2026-03-30'), p('theirs', '2026-03-10'), p('theirs', '2026-03-12')]
  });
  assert.deepEqual(tasks.map(t => t.kind), ['promise', 'chase']);
});

test('finds clear promises and their dates', () => {
  const cases = { // made on Wednesday 11 March 2026
    "I'll send the signed copy by Friday.": '2026-03-13',
    'I’ll share the numbers tomorrow.': '2026-03-12',
    'Will revert by EOD.': '2026-03-11',
    'We will deliver the report on 20th March.': '2026-03-20',
    'Let me check and come back to you next week.': '2026-03-20',
    'I am going to review it within 2 days.': '2026-03-13',
    'I will get back to you.': null
  };
  for (const [text, due] of Object.entries(cases)) {
    const [p] = extractPromises(text, now);
    assert.equal(p?.quote, text);
    assert.equal(p.due ? p.due.toISOString().slice(0, 10) : null, due, text);
  }
  assert.equal(findDue('by 31 feb', now), null);
});

test('does not report questions, conditions, refusals or other people', () => {
  for (const text of [
    'Will you send it by Friday?', "If it helps, I'll send a draft.", 'I will not share this.', "I'd send it if I could.",
    'He said he sent it.', 'I will be out on Friday.', "I'll be happy to join.", 'You will get an email.', "Once you confirm I'll book it.",
    'Please send it by Friday.', 'I sent it yesterday.'
  ]) assert.deepEqual(extractPromises(text, now), [], text);
  assert.ok(isAutomated('no-reply@bank.com') && isAutomated('support@shop.com') && !isAutomated('priya@example.com'));
});

test('teaching previews exactly what changes, stacks, and undoes itself', () => {
  const emails = [
    { id: '1', subject: 'x', from_address: 'Priya@Acme.com', triage_label: 'info', signals: {} },
    { id: '2', subject: 'y', from_address: 'z@acme.com', triage_label: 'info', signals: {} }
  ];
  const more = previewRule({ rules: [], emails, scope: 'sender', value: 'priya@acme.com', direction: 'more', now });
  assert.deepEqual([more.points, more.changes], [30, [{ id: '1', subject: 'x', from: 8, to: 5 }]]);
  assert.equal(previewRule({ rules: [], emails, scope: 'domain', value: 'acme.com', direction: 'less', now }).changes.length, 2);
  assert.equal(previewRule({ rules: [{ scope: 'sender', value: 'priya@acme.com', points: 30 }], emails, scope: 'sender', value: 'priya@acme.com', direction: 'less', now }).points, 0);
  assert.equal(validRule('domain', 'gmail.com'), null); // would cover half the world
  assert.equal(validRule('label', 'anything'), null);
});

test('the key line is copied exactly from the email', () => {
  const text = 'Hi there,\nHope you are well.\nCould you sign the renewal by Friday? Thanks.';
  assert.equal(keyLine({ triage_label: 'action', received_at: now }, text), 'Could you sign the renewal by Friday?');
  assert.equal(keyLine({ triage_label: 'newsletter', received_at: now }, text), null);
});

test('reads the first recipient, even when the name has a comma', () => {
  const { firstAddress } = require('../src/lib/emailText');
  assert.deepEqual(firstAddress('"Iyer, Meera" <m@x.com>, b@y.com'), { name: 'Iyer, Meera', address: 'm@x.com' });
  assert.deepEqual(firstAddress('b@y.com, c@z.com'), { name: 'b@y.com', address: 'b@y.com' });
});

test('a search for one day stays in that day, in the user’s timezone', () => {
  const timezone = 'Asia/Kolkata', now = Date.parse('2026-12-22T05:00:00Z'); // 10:30 there
  const iso = w => [w.from.toISOString(), w.to.toISOString()];
  assert.deepEqual(iso(searchWindow({ on: '2026-12-24', timezone, now })), ['2026-12-23T18:30:00.000Z', '2026-12-24T18:30:00.000Z']);
  assert.deepEqual(iso(searchWindow({ on: '2026-12-22', timezone, now })), ['2026-12-22T06:00:00.000Z', '2026-12-22T18:30:00.000Z'], 'today starts an hour from now');
  const gone = searchWindow({ on: '2026-12-20', timezone, now });
  assert.ok(gone.from >= gone.to);
  assert.deepEqual(iso(searchWindow({ days: 1, timezone, now })), ['2026-12-22T06:00:00.000Z', '2026-12-23T06:00:00.000Z']);
});
