'use strict';
const { DateTime } = require('luxon');

const WORK_START = parseInt(process.env.WORK_DAY_START || '9');  // hour, in the user's timezone
const WORK_END   = parseInt(process.env.WORK_DAY_END   || '18');
const SPREAD_MIN = 120; // gap between two suggestions on the same day, so they are real alternatives

/**
 * Find free meeting slots on weekdays inside working hours.
 * `busy` is [{ start, end }]; a buffer is kept free on both sides of each busy block.
 * Returns the earliest slots first, at most `maxPerDay` a day.
 */
function findSlots({
  busy, from, to, durationMin, timezone,
  workStart = WORK_START, workEnd = WORK_END,
  bufferMin = 10, stepMin = 30, maxPerDay = 2, limit = 6
}) {
  const ms = 60_000;
  const blocks = busy.map(b => ({
    start: new Date(b.start).getTime() - bufferMin * ms,
    end:   new Date(b.end).getTime() + bufferMin * ms
  }));
  const first = new Date(from).getTime();
  const last  = new Date(to).getTime();
  const slots = [];

  for (let day = DateTime.fromMillis(first, { zone: timezone }).startOf('day');
       day.toMillis() < last && slots.length < limit;
       day = day.plus({ days: 1 })) {
    if (day.weekday > 5) continue;
    const open  = day.set({ hour: workStart }).toMillis();
    const close = Math.min(day.set({ hour: workEnd }).toMillis(), last);
    let today = 0;

    for (let t = open; t + durationMin * ms <= close && today < maxPerDay && slots.length < limit;) {
      const end = t + durationMin * ms;
      const clash = t < first || blocks.some(b => t < b.end && end > b.start);
      if (clash) { t += stepMin * ms; continue; }
      slots.push({ start: new Date(t).toISOString(), end: new Date(end).toISOString() });
      today++;
      t += Math.max(SPREAD_MIN, durationMin) * ms;
    }
  }
  return slots;
}

/** The stretch to search: one day (`on`, as YYYY-MM-DD) or the next `days`, always at least an hour from now */
function searchWindow({ on, days = 7, timezone, now = Date.now() }) {
  const soonest = now + 60 * 60_000;
  const day = on ? DateTime.fromISO(on, { zone: timezone }).startOf('day') : null;
  if (!day?.isValid) return { from: new Date(soonest), to: new Date(soonest + days * 24 * 60 * 60_000) };
  return { from: new Date(Math.max(soonest, day.toMillis())), to: day.plus({ days: 1 }).toJSDate() };
}

module.exports = { findSlots, searchWindow };
