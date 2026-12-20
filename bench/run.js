'use strict';
/**
 * npm run bench       offline: token counts, rule accuracy, scheduler. Free, needs no keys.
 * npm run bench:live  also sends the made-up emails to Groq (needs GROQ_API_KEY) to measure accuracy.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { countTokens } = require('gpt-tokenizer/encoding/o200k_harmony'); // the tokenizer GPT-OSS uses
const baseline = require('./baseline');
const dataset = require('./dataset');
const questions = require('./questions');
const { extractSignals, ruleTriage } = require('../src/agents/priority');
const { buildTriageMessages, triageEmails, BATCH_SIZE } = require('../src/agents/emailTriage');
const { buildChatMessages, sanitizeActions } = require('../src/services/copilotService');
const { matchIntent } = require('../src/services/digest');
const { findSlots } = require('../src/services/availability');
const { cleanBody } = require('../src/lib/emailText');

const NOW = new Date('2026-03-11T09:00:00Z');
const DAILY_REQUESTS = 100; // Groq's documented base limit for openai/gpt-oss-20b
const TOP = 4;              // "near the top" = priority 1-4

const out = [];
const print = (s = '') => { out.push(s); console.log(s); };
const table = (head, rows) => {
  print(`| ${head.join(' | ')} |`);
  print(`|${head.map(() => '---').join('|')}|`);
  rows.forEach(r => print(`| ${r.join(' | ')} |`));
  print();
};
const pct = (n, d) => `${n}/${d} (${d ? Math.round((n / d) * 100) : 0}%)`;
const less = (a, b) => `${Math.round((1 - b / a) * 100)}% less`;
const tokens = messages => messages.reduce((n, m) => n + countTokens(m.content) + 4, 0); // +4: role and separators
const sum = xs => xs.reduce((a, b) => a + b, 0);

// ── Dataset rows shaped like the emails table ─────────────────────
const emails = dataset.map((d, n) => {
  const [, from_name, from_address] = d.from.match(/^(.*) <(.*)>$/);
  const headers = [
    { name: 'To', value: d.cc ? 'team@acme.example' : 'me@acme.example' },
    { name: 'Cc', value: d.cc ? 'me@acme.example' : '' },
    ...(d.bulk ? [{ name: 'List-Unsubscribe', value: '<https://x.example>' }] : []),
    ...(d.body.includes('wrote:') ? [{ name: 'In-Reply-To', value: '<id>' }] : [])
  ];
  const signals = extractSignals({ headers, labelIds: [], userEmail: 'me@acme.example' });
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    from_name, from_address, subject: d.subject, snippet: d.body.slice(0, 120), body_text: d.body,
    received_at: NOW, signals,
    rules: ruleTriage({ subject: d.subject, text: cleanBody(d.body), signals, receivedAt: NOW, now: NOW })
  };
});

function triageTokens() {
  const forAi = emails.filter(e => !e.rules.confident);
  const batches = [];
  for (let i = 0; i < forAi.length; i += BATCH_SIZE) batches.push(forAi.slice(i, i + BATCH_SIZE));

  const before   = sum(emails.map(e => tokens(baseline.triageMessages(e))));
  const cleaned  = sum(emails.map(e => tokens(baseline.triageMessages({ ...e, body_text: cleanBody(e.body_text) }))));
  const filtered = sum(forAi.map(e => tokens(baseline.triageMessages({ ...e, body_text: cleanBody(e.body_text) }))));
  const after    = sum(batches.map(b => tokens(buildTriageMessages(b))));
  const perDay = requests => Math.floor((DAILY_REQUESTS / requests) * emails.length);

  print('## Triage: tokens sent\n');
  table(['Version', 'Requests', 'Input tokens', 'Per email', 'Change', `Emails a day at ${DAILY_REQUESTS} requests`], [
    ['Before: one request per email', emails.length, before, Math.round(before / emails.length), '', perDay(emails.length)],
    ['+ strip quotes, signatures, links', emails.length, cleaned, Math.round(cleaned / emails.length), less(before, cleaned), perDay(emails.length)],
    ['+ rules handle obvious newsletters', forAi.length, filtered, Math.round(filtered / emails.length), less(before, filtered), perDay(forAi.length)],
    [`**Now: + ${BATCH_SIZE} emails per request**`, batches.length, after, Math.round(after / emails.length), `**${less(before, after)}**`, perDay(batches.length)]
  ]);
}

function score(title, results) {
  const at = fn => dataset.filter((d, i) => fn(d, results[i])).length;
  const must = dataset.filter(d => d.must).length;
  const rest = dataset.length - must;
  const due  = dataset.filter(d => d.deadline).length;
  print(`## ${title}\n`);
  table(['Measure', 'Result'], [
    ['Correct label', pct(at((d, r) => r?.label === d.label), dataset.length)],
    [`Important emails ranked P1-P${TOP}`, pct(at((d, r) => d.must && r?.priority <= TOP), must)],
    [`Unimportant emails kept out of P1-P${TOP}`, pct(at((d, r) => !d.must && !(r?.priority <= TOP)), rest)],
    ['Deadlines found', pct(at((d, r) => d.deadline && r?.deadline), due)]
  ]);
  const misses = dataset.map((d, i) => ({ d, r: results[i] })).filter(({ d, r }) => r?.label !== d.label || (r.priority <= TOP) !== d.must);
  if (misses.length) {
    print('<details><summary>Mistakes</summary>\n');
    table(['Email', 'Expected', 'Got'], misses.map(({ d, r }) =>
      [d.subject, `${d.label}, ${d.must ? 'important' : 'not important'}`, r ? `${r.label}, P${r.priority}` : 'no answer']));
    print('</details>\n');
  }
}

// ── Chat ──────────────────────────────────────────────────────────
const inbox = emails
  .map(e => ({ ...e, triage_label: e.rules.label, triage_priority: e.rules.priority, triage_summary: cleanBody(e.body_text, 100), triage_actions: [] }))
  .sort((a, b) => a.triage_priority - b.triage_priority);
const ctx = {
  emails: inbox, audit: [],
  events: [{ title: 'Weekly product sync', start_time: '2026-03-12T04:30:00Z', end_time: '2026-03-12T05:00:00Z', attendees: [], status: 'confirmed' }],
  stats: { total_emails: inbox.length, urgent: inbox.filter(e => e.triage_label === 'urgent').length, pending: 0 }
};

function chatTokens() {
  const quick = ['summarize today', 'what are my urgent emails', 'when is my next meeting', 'what should I do first today', 'inbox status'];
  const mean = (qs, f) => Math.round(sum(qs.map(f)) / qs.length);
  const before = q => tokens(baseline.chatMessages({ ctx, userName: 'Sam', message: q, now: NOW.toISOString() }));
  const after  = q => (matchIntent(q) ? 0 : tokens(buildChatMessages({ ctx, userName: 'Sam', message: q, now: NOW })));
  const asked = questions.map(x => x.q);
  print('## Chatbot: average input tokens per question\n');
  table(['Question type', 'Before', 'Now', 'Change'], [
    ['Quick buttons (summary, urgent, meetings, priorities, status)', mean(quick, before), mean(quick, after), less(mean(quick, before), mean(quick, after))],
    [`Typed questions (${asked.length} samples)`, mean(asked, before), mean(asked, after), less(mean(asked, before), mean(asked, after))]
  ]);
}

// ── Scheduler: compare with a separate brute-force check ──────────
function scheduler(runs = 10_000) {
  let seed = 42;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const MIN = 60_000;
  const zones = ['Asia/Kolkata', 'America/New_York', 'Europe/Berlin', 'UTC', 'Australia/Sydney'];
  const formats = Object.fromEntries(zones.map(z => [z, new Intl.DateTimeFormat('en-GB', { timeZone: z, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })]));
  const local = (t, zone) => {
    const p = Object.fromEntries(formats[zone].formatToParts(t).map(x => [x.type, x.value]));
    return { weekend: p.weekday === 'Sat' || p.weekday === 'Sun', minutes: Number(p.hour) * 60 + Number(p.minute) };
  };
  let offered = 0, invalid = 0, missed = 0, full = 0, spent = 0;

  for (let i = 0; i < runs; i++) {
    const timezone = zones[rnd(zones.length)];
    const from = new Date(Date.UTC(2026, rnd(12), 1 + rnd(28), rnd(24), rnd(60)));
    const to = new Date(from.getTime() + (1 + rnd(5)) * 24 * 60 * MIN);
    const durationMin = [15, 30, 45, 60, 90][rnd(5)];
    const busy = Array.from({ length: rnd(40) }, () => {
      const start = from.getTime() + rnd(5 * 24 * 60) * MIN;
      return { start, end: start + (15 + rnd(240)) * MIN };
    });
    const ok = t => {
      const a = local(t, timezone), end = t + durationMin * MIN;
      return !a.weekend && a.minutes >= 540 && a.minutes + durationMin <= 1080 && t >= from && end <= to.getTime()
        && busy.every(b => end <= b.start - 10 * MIN || t >= b.end + 10 * MIN);
    };
    const t0 = process.hrtime.bigint();
    const slots = findSlots({ busy, from, to, durationMin, timezone, workStart: 9, workEnd: 18 });
    spent += Number(process.hrtime.bigint() - t0) / 1e6;

    offered += slots.length;
    invalid += slots.filter(s => !ok(Date.parse(s.start))).length;
    if (!slots.length) {
      let exists = false; // half-hour grid, same as the scheduler offers
      for (let t = Math.ceil(from / (30 * MIN)) * 30 * MIN; t < to && !exists; t += 30 * MIN) exists = ok(t);
      if (exists) missed++; else full++;
    }
  }
  print('## Scheduling: random calendars checked by brute force\n');
  table(['Measure', 'Result'], [
    ['Calendars tested (5 timezones, whole year)', runs.toLocaleString('en-US')],
    ['Slots offered', offered.toLocaleString('en-US')],
    ['Slots that clashed, or fell outside working hours', invalid],
    ['Times it said "nothing free" when a slot existed', missed],
    ['Correctly reported as fully booked', full.toLocaleString('en-US')],
    ['Average time per search', `${(spent / runs).toFixed(2)} ms`]
  ]);
  return invalid + missed;
}

// ── Live ──────────────────────────────────────────────────────────
async function live() {
  const { completeJson, COPILOT_MODEL, TRIAGE_MODEL } = require('../src/lib/groq');
  const forAi = emails.filter(e => !e.rules.confident);
  const answers = new Map(emails.filter(e => e.rules.confident).map(e => [e.id, e.rules]));
  const used = { prompt: 0, completion: 0, requests: 0, ms: [] };

  for (let i = 0; i < forAi.length; i += BATCH_SIZE) {
    const batch = forAi.slice(i, i + BATCH_SIZE);
    console.error(`triage ${i + batch.length}/${forAi.length}…`);
    const r = await triageEmails(batch, { now: NOW });
    r.results.forEach((x, n) => answers.set(batch[n].id, x));
    used.prompt += r.usage?.prompt_tokens || 0;
    used.completion += r.usage?.completion_tokens || 0;
    used.requests++;
    used.ms.push(r.latencyMs);
  }
  score(`Live triage with ${TRIAGE_MODEL}`, emails.map(e => answers.get(e.id)));
  table(['Cost of triaging the set', 'Measured'], [
    ['Requests', used.requests],
    ['Input / output tokens', `${used.prompt} / ${used.completion}`],
    ['Total tokens per email', Math.round((used.prompt + used.completion) / emails.length)],
    ['Average time per request', `${Math.round(sum(used.ms) / used.ms.length)} ms`]
  ]);

  const rows = [];
  let passed = 0;
  for (const { q, expect, action } of questions) {
    console.error(`chat: ${q}`);
    await new Promise(r => setTimeout(r, 15_000)); // stay under 8K tokens a minute
    const c = await completeJson({ model: COPILOT_MODEL, maxTokens: 2048, temperature: 0.4, messages: buildChatMessages({ ctx, userName: 'Sam', message: q, now: NOW }) });
    let reply = {};
    try { reply = JSON.parse(c.choices[0].message.content); } catch { /* counts as a fail */ }
    const ok = expect.every(re => re.test(reply.reply || '')) && (!action || sanitizeActions(reply.actions, ctx, q).some(action));
    if (ok) passed++;
    rows.push([q, ok ? 'pass' : '**fail**', c.usage?.total_tokens ?? '?']);
  }
  print(`## Live chatbot with ${COPILOT_MODEL}: ${pct(passed, questions.length)} correct\n`);
  table(['Question', 'Result', 'Tokens'], rows);
}

(async () => {
  const isLive = process.argv.includes('--live');
  if (isLive && !process.env.GROQ_API_KEY) {
    console.error('bench:live needs GROQ_API_KEY in .env');
    process.exit(1);
  }
  print('# ARIA benchmark\n');
  print(`${emails.length} made-up emails with hand-written answers (\`bench/dataset.js\`). The same author wrote the rules and the emails, so expect lower accuracy on real mail. Input tokens are counted with the o200k_harmony tokenizer.\n`);
  triageTokens();
  chatTokens();
  score('Priority from rules alone (no AI, 0 tokens)', emails.map(e => e.rules));
  const errors = scheduler();
  if (isLive) await live();
  else print('AI accuracy, output tokens and response times are not included: they need `npm run bench:live`.');
  fs.writeFileSync(path.join(__dirname, isLive ? 'RESULTS-LIVE.md' : 'RESULTS.md'), `${out.join('\n').trim()}\n`);
  process.exitCode = errors ? 1 : 0;
})().catch(err => { console.error('Benchmark failed:', err.message); process.exit(1); });
