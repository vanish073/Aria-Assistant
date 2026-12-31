'use strict';
const { DateTime } = require('luxon');

/**
 * Fit my day. Decides which emails and promises fit in the time you have, and where in the
 * day they go. Arithmetic only: no AI call.
 */
const WORK_START = parseInt(process.env.WORK_DAY_START || '9');
const WORK_END   = parseInt(process.env.WORK_DAY_END   || '18');
const MIN = 60_000;
const STEPS = [3, 5, 8, 10, 15, 20, 25];
const BASE = { urgent: 8, action: 8, meeting: 3, info: 1 };

/** Rough minutes to read an email and do what it asks */
function estimateMinutes(e) {
  const words = (e.body_text || e.snippet || '').split(/\s+/).length;
  const extraSteps = Math.min(Math.max((e.triage_actions || []).length - 1, 0), 2);
  const raw = Math.min(words, 1500) / 230 + (BASE[e.triage_label] ?? 1) + (e.requires_response ? 4 : 0) + extraSteps * 3;
  return STEPS.find(s => s >= raw) ?? STEPS.at(-1);
}

/** Deadlines are stored as the end of a calendar day in UTC, so compare them by date */
const dueDay = due => (due ? new Date(due).toISOString().slice(0, 10) : null);

/** Everything that could go in the plan, most important first */
function buildTasks({ emails = [], promises = [], today }) {
  const tasks = [];
  for (const e of emails) {
    if (['newsletter', 'spam'].includes(e.triage_label)) continue;
    const needsYou = ['urgent', 'action', 'meeting'].includes(e.triage_label) || e.requires_response || e.deadline;
    if (!needsYou || e.triage_priority > 7) continue;
    tasks.push({
      kind: 'email', id: e.id, status: e.status, title: e.subject || '(no subject)', person: e.from_name || e.from_address,
      detail: e.triage_summary || e.snippet || '', priority: e.triage_priority, due: dueDay(e.deadline), minutes: estimateMinutes(e)
    });
  }
  const soon = DateTime.fromISO(today).plus({ days: 3 }).toISODate();
  for (const p of promises) {
    const due = dueDay(p.due);
    if (!due) continue;
    const person = p.person_name || p.person_address;
    if (p.direction === 'mine' && due <= soon) {
      tasks.push({ kind: 'promise', id: p.id, title: `Keep your promise to ${person}`, person, detail: p.quote, priority: due <= today ? 2 : 4, due, minutes: 10 });
    } else if (p.direction === 'theirs' && due < today) {
      tasks.push({ kind: 'chase', id: p.id, title: `Ask ${person} for an update`, person, detail: p.quote, priority: 5, due, minutes: 3 });
    }
  }
  return tasks.sort((a, b) =>
    a.priority - b.priority || (a.due || '9999').localeCompare(b.due || '9999') || a.minutes - b.minutes);
}

const isAllDay = e => new Date(e.end_time) - new Date(e.start_time) >= 20 * 60 * MIN;
const blocking = events => events
  .filter(e => !isAllDay(e))
  .map(e => ({ start: +new Date(e.start_time), end: +new Date(e.end_time), title: e.title }))
  .sort((a, b) => a.start - b.start);

/** "I have 25 minutes": the most important tasks that fit before the time, or the next meeting, runs out */
function fitNow({ tasks, events, minutes, now = new Date() }) {
  const t = +now;
  const busy = blocking(events);
  const current = busy.find(b => b.start <= t && b.end > t);
  const next = busy.find(b => b.start > t);
  const untilNext = next ? Math.floor((next.start - t) / MIN) : Infinity;
  const available = current ? 0 : Math.min(minutes, untilNext);

  let used = 0;
  const items = [];
  for (const task of tasks) {
    if (used + task.minutes > available) continue;
    items.push(task);
    used += task.minutes;
  }
  return {
    asked: minutes, available, used, items,
    inMeeting: current ? { title: current.title, until: new Date(current.end).toISOString() } : null,
    cutShortBy: !current && available < minutes ? { title: next.title, start: new Date(next.start).toISOString() } : null
  };
}

/**
 * Place tasks in the gaps between meetings, in working hours. Work is done in sittings of at
 * most `sitting` minutes with a rest between them, so the plan never fills the whole day.
 * After hours and at weekends it plans the next working day.
 */
function planDay({ tasks, events, now = new Date(), timezone = 'UTC', workStart = WORK_START, workEnd = WORK_END, sitting = 45, rest = 60, buffer = 5 }) {
  const local = DateTime.fromJSDate(now, { zone: timezone });
  let day = local.startOf('day');
  const closing = d => d.set({ hour: 0 }).plus({ hours: workEnd });
  if (day.weekday > 5 || local > closing(day).minus({ minutes: 15 })) {
    do { day = day.plus({ days: 1 }); } while (day.weekday > 5);
  }
  const dayStart = +day, dayEnd = +day.plus({ days: 1 });
  const todays = events.filter(e => +new Date(e.start_time) < dayEnd && +new Date(e.end_time) > dayStart);
  const busy = blocking(todays);

  const open = +day.plus({ hours: workStart });
  const close = +closing(day);
  let cursor = Math.max(open, Math.ceil(+now / (5 * MIN)) * 5 * MIN);
  const left = [...tasks];
  const placed = [];

  while (left.length && cursor < close) {
    const clash = busy.find(b => cursor < b.end + buffer * MIN && cursor >= b.start - buffer * MIN);
    if (clash) { cursor = clash.end + buffer * MIN; continue; }
    const next = busy.find(b => b.start > cursor);
    const limit = Math.min(close, next ? next.start - buffer * MIN : Infinity, cursor + sitting * MIN);

    let t = cursor;
    for (let i = 0; i < left.length;) {
      const end = t + left[i].minutes * MIN;
      if (end > limit) { i++; continue; }
      const [task] = left.splice(i, 1);
      placed.push({ ...task, start: new Date(t).toISOString(), end: new Date(end).toISOString() });
      t = end;
    }
    cursor = t > cursor ? t + rest * MIN : next ? next.end + buffer * MIN : close;
  }

  return {
    date: day.toISODate(),
    isToday: day.hasSame(local, 'day'),
    workStart: new Date(open).toISOString(),
    workEnd: new Date(close).toISOString(),
    meetings: todays.filter(e => !isAllDay(e)).map(e => ({ id: e.id, title: e.title, start: new Date(e.start_time).toISOString(), end: new Date(e.end_time).toISOString() })),
    allDay: todays.filter(isAllDay).map(e => e.title),
    tasks: placed,
    later: left
  };
}

module.exports = { estimateMinutes, buildTasks, fitNow, planDay };
