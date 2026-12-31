import { CalendarIcon, ChartGanttIcon, HandshakeIcon, InboxIcon, MessageSquareTextIcon, SlidersHorizontalIcon } from 'lucide-react';
import { Brand } from '@/components/brand';
import { hourRange, Ribbon } from '@/components/ribbon';
import { slideLayer, useSlide, useTween } from '@/lib/hooks';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { at, DAY, fit, PLAN } from './sample';

const RANGE = hourRange([at(9), at(17)]);
const NAV: [typeof InboxIcon, string, string?][] = [[ChartGanttIcon, 'Today'], [InboxIcon, 'Inbox', '11'], [HandshakeIcon, 'Promises', '3'], [CalendarIcon, 'Calendar'], [SlidersHorizontalIcon, 'Rules']];

/** The Today screen of the real app, with sample data, for the laptop */
export function TodayPreview() {
  return (
    <div className="@container flex h-[clamp(360px,56vw,640px)] text-left">
      <div className="hidden w-48 shrink-0 flex-col gap-0.5 border-r bg-sunken p-2 pt-4 @min-[760px]:flex">
        <Brand className="mb-4 px-2 text-base" />
        {NAV.map(([Icon, name, count], i) => (
          <div key={name} className={cn('flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-foreground-2', i === 0 && 'bg-raised font-medium text-foreground shadow-sm dark:bg-muted')}>
            <Icon className="size-4" />{name}{count && <span className="ml-auto text-foreground-3">{count}</span>}
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1 px-5 pt-6 @min-[760px]:px-8 @min-[760px]:pt-8">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="text-xl font-semibold">Wednesday, 18 March</p>
            <p className="text-sm text-foreground-2">3 meetings and 11 things to handle, about 2 h</p>
          </div>
          <span className="hidden h-8 w-56 items-center gap-2 rounded-lg border border-border-strong bg-raised px-2.5 text-sm text-foreground-3 @min-[760px]:flex">
            <MessageSquareTextIcon className="size-4" /><span className="flex-1">Ask Aria</span><kbd className="rounded-xs border border-current/25 px-1 font-sans text-xs leading-4">Ctrl K</kbd>
          </span>
        </div>
        <div className="mt-6">
          <Ribbon animate axis range={RANGE} blocks={DAY} now={at(10, 32)} />
        </div>
        <ol className="mt-4 hidden @min-[560px]:block">
          {PLAN.map(([time, title, note, minutes, who], i) => (
            <li key={title} className="grid grid-cols-[64px_24px_minmax(0,1fr)_auto] items-center gap-3 border-t py-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-backwards motion-safe:duration-500" style={{ animationDelay: `${1300 + i * 90}ms` }}>
              <span className={cn('text-sm tabular-nums', minutes ? 'text-accent-text' : 'text-foreground')}>{time}</span>
              <Who name={who} />
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{title}</span><span className="block truncate text-xs text-foreground-2">{note}</span></span>
              <span className="text-xs tabular-nums text-foreground-3">{minutes ? `${minutes} min` : ''}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** The same Today screen as it looks on a phone: the plan as a list */
export function PhoneTodayPreview() {
  return (
    <div className="px-5 text-left">
      <p className="text-xl font-semibold">Wednesday, 18 March</p>
      <p className="text-xs text-foreground-2">3 meetings and 11 things to handle</p>
      <ol className="mt-4">
        {PLAN.map(([time, title, note, minutes, who]) => (
          <li key={title} className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-x-3 border-t py-2.5">
            <Who name={who} />
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{title}</span><span className="block truncate text-xs text-foreground-2"><span className={cn('tabular-nums', minutes ? 'text-accent-text' : 'text-foreground')}>{time}</span>, {minutes ? `${minutes} min` : note.toLowerCase()}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const SPARE = [10, 25, 45, 60];

/** The sender's initials, or a calendar for a meeting, as in the app */
const Who = ({ name }: { name?: string }) => !name
  ? <span className="grid size-6 place-items-center"><CalendarIcon className="size-3.5 text-foreground-3" /></span>
  : <span className="grid size-6 place-items-center rounded-full bg-muted text-[11px] font-medium text-foreground-2">{initials(name)}</span>;

/** The spare time panel from the app, as it looks on a phone */
export function FitPreview({ minutes, onMinutes }: { minutes: number; onMinutes?: (m: number) => void }) {
  const { rows, used, count } = fit(minutes);
  const { box, thumb } = useSlide<HTMLDivElement>(minutes);
  const shownUsed = useTween(used);
  return (
    <div className="px-5 text-left">
      <p className="text-xs text-foreground-2">Today, 2 hours to handle</p>
      <p className="text-xl font-semibold">Spare time</p>
      <div ref={box} role="group" aria-label="Minutes you have" className="relative mt-3 flex gap-0.5 rounded-lg bg-muted p-0.5">
        <span ref={thumb} aria-hidden className={cn(slideLayer, 'rounded-md bg-accent')} />
        {SPARE.map((m) => (
          <button key={m} type="button" aria-pressed={m === minutes} data-thumb-on={m === minutes ? '' : undefined} onClick={() => onMinutes?.(m)} className={cn('relative h-8 flex-1 rounded-md text-sm font-medium transition-colors duration-300', m === minutes ? 'bg-accent text-on-accent' : 'text-foreground-2 hover:text-foreground')}>{m} min</button>
        ))}
      </div>
      <ol className="mt-3">
        {rows.map((r) => (
          <li key={r.title} className={cn('group grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b py-2.5', !r.fits && 'later')}>
            <span className="truncate text-sm font-medium transition-colors duration-500 group-[.later]:font-normal group-[.later]:text-foreground-3">{r.title}</span><span className="text-xs text-foreground-3">{r.minutes} min</span>
            <span className="col-span-2 truncate text-xs text-foreground-2 transition-colors duration-500 group-[.later]:text-foreground-3">{r.fits ? r.note : 'Later'}</span>
          </li>
        ))}
      </ol>
      <p className="pt-3 text-xs text-foreground-2"><span aria-hidden>{count} {count === 1 ? 'email' : 'emails'} in {shownUsed} of {minutes} minutes</span><span aria-live="polite" className="sr-only">{count} {count === 1 ? 'email' : 'emails'} in {used} of {minutes} minutes</span></p>
    </div>
  );
}
