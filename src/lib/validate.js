'use strict';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Parse a non-negative integer query param, falling back on bad input and capping at max */
function toInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) || n < 0 ? fallback : Math.min(n, max);
}

/** Parse a start/end pair; returns null unless both are valid dates and start <= end */
function parseRange(start, end) {
  const range = { start: new Date(start), end: new Date(end) };
  return range.start <= range.end ? range : null; // Invalid Date compares false
}

/** A timezone name the runtime knows, or UTC */
function validTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return typeof tz === 'string' ? tz : 'UTC';
  } catch { return 'UTC'; }
}

const isEmail = v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(v);

module.exports = { isUuid, toInt, parseRange, validTimezone, isEmail };
