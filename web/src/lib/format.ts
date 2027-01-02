export const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const LOCALE = 'en-IN';
type When = string | number | Date;

const formatter = (options: Intl.DateTimeFormatOptions) => (d: When) => new Date(d).toLocaleString(LOCALE, options);
export const time = formatter({ hour: 'numeric', minute: '2-digit' });
export const hour = formatter({ hour: 'numeric' });
export const dayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
export const dayShort = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
export const dayTime = formatter({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const weekday = formatter({ weekday: 'short' });
export const dayNumber = formatter({ day: 'numeric', month: 'short' });

/** Local calendar day, as 2026-12-21 */
export const dayKey = (d: When) => new Date(d).toLocaleDateString('en-CA');
export const number = (n: number | string | null | undefined) => Number(n ?? 0).toLocaleString(LOCALE);
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const minutesBetween = (a: When, b: When) => Math.round((+new Date(b) - +new Date(a)) / 6e4);

/** Time for today's mail, date for older mail */
export const when = (d: When) => (dayKey(d) === dayKey(Date.now()) ? time(d) : dayNumber(d));

/** Deadlines are whole days, stored as the end of that day in UTC */
export function due(d: string | null) {
  if (!d) return null;
  const day = new Date(d).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(day) - Date.parse(dayKey(Date.now()))) / 864e5);
  const text =
    days < -1 ? `${-days} days late`
    : days === -1 ? '1 day late'
    : days === 0 ? 'Due today'
    : days === 1 ? 'Due tomorrow'
    : `Due ${new Date(day).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
  return { days, text, late: days < 0 };
}

export const gmailLink = (account: string, thread: string | null) =>
  `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}#all/${encodeURIComponent(thread ?? '')}`;

/** 45 min, 1 h, 1 h 24 min */
export const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`);

/** PN for Priya Nair, B for billing@northwind.example */
export const initials = (name: string) => {
  const words = name.replace(/@.*/, '').split(/[\s._-]+/).filter((w) => /^\p{L}/u.test(w));
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase() || '?';
};
