// Sample data for the landing page. Nothing here comes from a real inbox.
import type { Block } from '@/components/ribbon';

export const at = (h: number, m = 0) => new Date(2026, 2, 18, h, m).getTime();

/** Emails in one sitting, each given its share of the time */
const emails = (id: string, start: number, end: number, titles: string[]): Pick<Block, 'id' | 'start' | 'end' | 'mail' | 'parts'> => ({
  id, start, end, mail: true,
  parts: titles.map((title, i) => ({ id: `${id}-${i}`, title, start: start + ((end - start) * i) / titles.length, end: start + ((end - start) * (i + 1)) / titles.length })),
});

export const DAY: Block[] = [
  { id: 'm1', start: at(9, 30), end: at(10, 30), title: 'Team sync', note: '9:30 to 10:30' },
  { ...emails('s1', at(10, 35), at(11, 20), ['Sign the renewal', 'Approve the quote', 'Board numbers', 'Reply to Karan']), title: '4 emails', note: '45 min' },
  { id: 'm2', start: at(12), end: at(13), title: 'Lunch', note: '12:00 to 1:00' },
  { ...emails('s2', at(13, 5), at(13, 50), ['Ask Rahul', 'Site visit', 'Contract edits', 'Invoice 204', 'Team offsite']), title: '5 emails', note: '45 min' },
  { id: 'm3', start: at(14, 30), end: at(16), title: 'Board prep', note: '2:30 to 4:00' },
  { ...emails('s3', at(16, 5), at(16, 50), ['Review the brief', 'Thank Meera']), title: '2 emails', note: '45 min' },
];

export const PLAN: [time: string, title: string, note: string, minutes: number, who?: string][] = [
  ['10:35 am', 'Sign the supplier renewal', 'Priya Nair, due today', 10, 'Priya Nair'],
  ['10:45 am', 'Approve the new quote', 'Rahul Mehta, waiting for your reply', 8, 'Rahul Mehta'],
  ['10:55 am', 'Q1 numbers for the board', 'Anita Desai, due Thursday', 20, 'Anita Desai'],
  ['12:00 pm', 'Lunch with Anita', 'Until 1:00 pm', 0],
  ['1:05 pm', 'Ask Rahul for the drawings', '“We will deliver them on 16 March”, 2 days late', 3, 'Rahul Mehta'],
];

export const MAIL: [title: string, note: string, minutes: number][] = [
  ['Sign the supplier renewal', 'Priya Nair, due today', 10],
  ['Approve the new quote', 'Rahul Mehta, waiting for your reply', 8],
  ['Q1 numbers for the board', 'Anita Desai, due Thursday', 20],
  ['Move Thursday’s review?', 'Karan Shah, about a meeting', 5],
  ['Comments on the brief', 'Meera Iyer, no date', 15],
];

/** What fits in the minutes given, most important first, skipping what is too long */
export function fit(minutes: number) {
  let used = 0;
  const rows = MAIL.map(([title, note, m]) => {
    const fits = used + m <= minutes;
    if (fits) used += m;
    return { title, note, minutes: m, fits };
  });
  return { rows, used, count: rows.filter((r) => r.fits).length };
}

/** Sample questions for the Ask demo. The first four are answered without AI; the last shows the agent's steps. */
export const DEMO: { q: string; a: string; steps?: [label: string, detail: string][] }[] = [
  { q: 'Summarize today', a: 'Three meetings and 11 emails to handle, about two hours. Start with the supplier renewal: Priya needs it signed today. Rahul’s drawings are 2 days late, so it is time to ask.' },
  {
    q: 'Which invoices are overdue, and when can I deal with them?',
    a: 'Invoice 198 from Northwind, ₹85,000, is 11 days overdue. Invoice 204, ₹1,20,000, is due on 25 March. You have 40 free minutes at 11:20 today, before lunch with Anita.',
    steps: [['Searching mail for “invoice”', '2 found'], ['Read “Invoice 198 overdue”', ''], ['Checking your calendar, 18 Mar', '3 events']],
  },
  { q: 'What should I do first?', a: 'Sign the supplier renewal for Priya Nair. It is due today and takes about 10 minutes, so it fits straight after your team sync.' },
  { q: 'When is my next meeting?', a: 'Lunch with Anita at 12:00, for an hour. Board prep follows at 2:30.' },
];
