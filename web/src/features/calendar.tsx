import { CalendarPlusIcon, VideoIcon } from 'lucide-react';
import { Hours, hourRange, Ribbon, type Block } from '@/components/ribbon';
import { Failed, Page, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useBooking } from '@/features/booking';
import { dayKey, dayLong, dayNumber, plural, time, weekday } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { useWeek } from '@/lib/queries';
import type { CalendarEvent } from '@/lib/types';
import { cn } from '@/lib/utils';

const isAllDay = (e: CalendarEvent) => +new Date(e.end_time) - +new Date(e.start_time) >= 72e6;
const span = (e: CalendarEvent) => `${time(e.start_time)} to ${time(e.end_time)}`;
/** Minutes since midnight, as a time on one shared day, so every row uses the same scale */
const onClock = (t: string) => { const d = new Date(t); return new Date(2000, 0, 1, d.getHours(), d.getMinutes()).getTime(); };
const clock = (h: number) => new Date(2000, 0, 1, h).getTime();

function facts(e: CalendarEvent) {
  const people = e.attendees?.length ?? 0;
  return [people > 0 && plural(people, 'person', 'people'), e.ai_scheduled && 'Booked by Aria', e.status === 'tentative' && 'Not confirmed'].filter(Boolean).join(', ');
}

export function Calendar() {
  const { data: events, error, refetch } = useWeek();
  const book = useBooking();
  const now = useNow();
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${today}T12:00`); d.setDate(d.getDate() + i); return d; });
  const timed = (events ?? []).filter((e) => !isAllDay(e));
  // An event that runs past midnight is cut at the end of its first day
  const blockOf = (e: CalendarEvent): Block => ({ id: e.id, title: e.title, note: time(e.start_time), start: onClock(e.start_time), end: dayKey(e.end_time) === dayKey(e.start_time) ? onClock(e.end_time) : clock(24) });
  const range = hourRange([clock(9), clock(18), ...timed.flatMap((e) => { const b = blockOf(e); return [b.start, b.end]; })]);

  return (
    <Page>
      <PageHeader title="Calendar" action={<Button variant="primary" onClick={() => book({})}><CalendarPlusIcon />Find a time</Button>}>
        {events ? `${plural(timed.length, 'meeting')} in the next 7 days` : 'The next 7 days'}
      </PageHeader>
      {error && !events ? <Failed error={error} retry={refetch} /> : !events ? <Skeleton className="mt-6 h-110 animate-in rounded-lg fade-in-0" /> : (
        <div className="mt-6 md:rounded-lg md:border">
          <div className="grid grid-cols-[88px_minmax(0,1fr)] pr-4 pt-3 max-md:hidden"><span /><Hours range={range} /></div>
          {days.map((day) => {
            const key = dayKey(day), list = timed.filter((e) => dayKey(e.start_time) === key);
            const allDay = events.filter((e) => isAllDay(e) && dayKey(e.start_time) <= key && key < dayKey(e.end_time));
            const isToday = key === today, busy = list.length + allDay.length > 0;
            return (
              <section key={key} aria-label={dayLong(day)} className={cn('grid border-t py-3 first-of-type:border-t-0 md:grid-cols-[88px_minmax(0,1fr)] md:min-h-16 md:py-0 md:pr-4 md:first-of-type:border-t', !busy && 'max-md:hidden')}>
                <h2 className="flex items-baseline gap-1.5 md:flex-col md:justify-center md:gap-0 md:pl-4">
                  <span className={isToday ? 'font-medium' : undefined}>{isToday ? 'Today' : weekday(day)}</span>
                  <span className="text-sm font-normal text-foreground-3">{dayNumber(day)}</span>
                </h2>
                <div className="flex flex-col justify-center max-md:hidden">
                  {allDay.length > 0 && <p className="my-1.5 truncate rounded-md border border-border-strong bg-background px-2.5 py-1 text-sm"><span className="font-medium">{allDay.map((e) => e.title).join(', ')}</span><span className="text-foreground-2">, all day</span></p>}
                  {(list.length > 0 || allDay.length === 0) && (
                    <Ribbon
                      range={range}
                      blocks={list.map(blockOf)}
                      now={isToday ? onClock(new Date(now).toISOString()) : null}
                      className="my-2"
                      wrap={(block, node) => <EventPopover key={block.id} event={list.find((e) => e.id === block.id)!}>{node}</EventPopover>}
                    />
                  )}
                </div>
                <ul className="mt-1.5 grid gap-2 md:hidden">
                  {allDay.map((e) => <li key={e.id} className="flex gap-3"><span className="w-20 shrink-0 text-sm text-foreground-2">All day</span>{e.title}</li>)}
                  {list.map((e) => (
                    <li key={e.id} className="flex gap-3">
                      <span className="w-20 shrink-0 text-sm text-foreground-2">{time(e.start_time)}</span>
                      <div className="min-w-0"><p className="font-medium">{e.title}</p><p className="text-sm text-foreground-2">Until {time(e.end_time)}{facts(e) && `, ${facts(e).toLowerCase().replace('aria', 'Aria')}`}</p></div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {events.length === 0 && <p className="border-t py-4 text-sm text-foreground-2 md:px-4">Nothing booked. Events from your Google Calendar appear here</p>}
        </div>
      )}
    </Page>
  );
}

function EventPopover({ event: e, children }: { event: CalendarEvent; children: React.ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" aria-label={e.title}>
        <p className="font-medium wrap-anywhere">{e.title}</p>
        <p className="text-sm text-foreground-2">{dayLong(e.start_time)}</p>
        <p className="text-sm text-foreground-2">{span(e)}</p>
        {(facts(e) || e.location) && <p className="mt-2 text-sm text-foreground-2 wrap-anywhere">{[facts(e), e.location].filter(Boolean).join('. ')}</p>}
        {e.google_meet_link?.startsWith('https://') && <Button asChild className="mt-3"><a href={e.google_meet_link} target="_blank" rel="noopener"><VideoIcon />Join the call</a></Button>}
      </PopoverContent>
    </Popover>
  );
}
