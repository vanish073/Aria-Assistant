import { useState } from 'react';
import { CalendarIcon, CheckIcon, ChevronRightIcon } from 'lucide-react';
import { Link } from 'react-router';
import { hourRange, Ribbon, sittings, type Block } from '@/components/ribbon';
import { Failed, Page, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AskBar } from '@/features/ask';
import { Segmented } from '@/components/ui/toggle-group';
import { Tooltip } from '@/components/ui/tooltip';
import { dayLong, dayShort, due, duration, initials, minutesBetween, plural, time } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { usePlan, useSetEmailStatus, useSetPromise } from '@/lib/queries';
import type { Fit, Plan, PlacedTask, Task } from '@/lib/types';
import { cn } from '@/lib/utils';

const SPARE = [['10', '10 min'], ['25', '25 min'], ['45', '45 min'], ['60', '60 min']] as const;
type Spare = (typeof SPARE)[number][0];
type Pointing = { active: string | null; onActive: (id: string | null) => void };

const path = (t: Task) => (t.kind === 'email' ? `/inbox/${encodeURIComponent(t.id)}` : '/promises');

function Note({ task }: { task: Task }) {
  const d = due(task.due);
  // For a promise the name is already in the title, so show the words instead
  const what = task.kind === 'email' ? task.person : `“${task.detail.replace(/[.!]$/, '')}”`;
  return <>{what}{d && <>, <span className={d.late ? 'text-danger' : undefined}>{d.text.replace(/^D/, 'd')}</span></>}</>;
}

const readSpare = (): Spare => {
  const saved = localStorage.getItem('spare');
  return SPARE.find(([v]) => v === saved)?.[0] ?? '25';
};

export function Today() {
  const [spare, setSpare] = useState(readSpare);
  const [active, onActive] = useState<string | null>(null);
  const { data: plan, error, refetch, isPlaceholderData } = usePlan(Number(spare));

  if (error && !plan) return <Page><Failed error={error} retry={refetch} /></Page>;
  if (!plan) return <Loading />;

  const minutes = plan.tasks.reduce((n, t) => n + t.minutes, 0);
  return (
    <Page>
      <PageHeader title={dayLong(plan.workStart)} action={<AskBar className="max-lg:hidden" />}>
        {!plan.isToday && 'Your next working day. '}
        {plural(plan.meetings.length, 'meeting')} and {plan.tasks.length ? `${plural(plan.tasks.length, 'thing')} to handle, about ${duration(minutes)}` : 'nothing to handle'}
      </PageHeader>
      <Day plan={plan} active={active} onActive={onActive} />
      <div className="mt-12 grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_288px]">
        <Agenda plan={plan} active={active} onActive={onActive} />
        <section aria-labelledby="spare" className="order-first lg:order-none lg:sticky lg:top-8">
          <h2 id="spare" className="text-md font-medium">Spare time</h2>
          <p className="mb-3 text-sm text-foreground-2">Say how long you have, and Aria picks what fits</p>
          <Segmented
            aria-label="Minutes you have"
            tone="accent"
            value={spare}
            options={SPARE}
            onValueChange={(v) => { setSpare(v); localStorage.setItem('spare', v); }}
          />
          {plan.fit && <FitList fit={plan.fit} active={active} onActive={onActive} stale={isPlaceholderData} />}
        </section>
      </div>
    </Page>
  );
}

function Day({ plan, ...pointing }: { plan: Plan } & Pointing) {
  const now = useNow();
  const blocks: Block[] = [
    ...plan.meetings.map((m) => ({ ...m, note: time(m.start) })),
    ...sittings(plan.tasks).map((s) => ({
      id: `mail-${s.start}`,
      start: s.start,
      end: s.end,
      mail: true,
      title: plural(s.tasks.length, 'task'),
      note: `${minutesBetween(s.start, s.end)} min`,
      parts: s.tasks.map((t) => ({ id: t.id, title: t.title, start: t.start, end: t.end, href: `#${path(t)}` })),
    })),
  ];
  const range = hourRange([plan.workStart, plan.workEnd, ...blocks.flatMap((b) => [b.start, b.end])]);
  return (
    <section aria-label="Your day" className="mt-8">
      <Ribbon axis range={range} blocks={blocks} now={plan.isToday ? now : null} {...pointing} />
      {plan.allDay.length > 0 && <p className="mt-3 text-sm text-foreground-2">All day: {plan.allDay.join(', ')}</p>}
    </section>
  );
}

function Agenda({ plan, active, onActive }: { plan: Plan } & Pointing) {
  const rows = [
    ...plan.meetings.map((meeting) => ({ at: meeting.start, meeting, task: null })),
    ...plan.tasks.map((task) => ({ at: task.start, task, meeting: null })),
  ].sort((a, b) => +new Date(a.at) - +new Date(b.at));

  return (
    <section aria-labelledby="plan">
      <h2 id="plan" className="mb-2 text-md font-medium">{plan.isToday ? 'Plan for today' : `Plan for ${dayShort(plan.workStart)}`}</h2>
      {rows.length === 0 && <p className="border-t py-4 text-foreground-2">Nothing needs you, and there are no meetings</p>}
      <ol>
        {rows.map(({ at, task, meeting }) => (
          <li key={task?.id ?? meeting?.id} className="border-t">
            {task ? <TaskRow task={task} active={active === task.id} onActive={onActive} /> : meeting && (
              <div className={row}>
                <RowTime at={at} />
                <span className="grid size-7 place-items-center"><CalendarIcon aria-hidden className="size-4 text-foreground-3" /></span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{meeting.title}</p>
                  <p className="truncate text-sm text-foreground-2">Until {time(meeting.end)}, {duration(minutesBetween(meeting.start, meeting.end))}</p>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {plan.later.length > 0 && (
        <details className="group border-t py-2.5 md:px-2">
          <summary className="flex w-fit list-none items-center gap-1.5 rounded-sm text-foreground-2 hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon aria-hidden className="size-4 transition-transform group-open:rotate-90" />
            {plural(plan.later.length, 'more thing')} can wait
          </summary>
          <ul className="mt-2 grid gap-1.5 pl-5.5">
            {plan.later.map((t) => <li key={t.id}><Link to={path(t)} className="text-foreground-2 underline-offset-4 hover:text-foreground hover:underline">{t.title}</Link></li>)}
          </ul>
        </details>
      )}
      <p className="border-t pt-3 text-sm text-foreground-3 md:px-2">Times are estimates from the length of each email and what it asks for</p>
    </section>
  );
}

// Time, who, what, then minutes and done: the same columns for meetings and email
const row = 'relative grid grid-cols-[64px_28px_minmax(0,1fr)_auto] items-center gap-x-3 py-3 md:px-2';

/** In the planner's two pens: ink for a meeting, cobalt for what Aria placed */
const RowTime = ({ at, placed }: { at: string; placed?: boolean }) => (
  <time dateTime={at} className={cn('whitespace-nowrap text-sm tabular-nums', placed ? 'text-accent-text' : 'text-foreground')}>{time(at)}</time>
);

const Initials = ({ name }: { name: string }) => (
  <span aria-hidden className="grid size-7 place-items-center rounded-full bg-muted text-xs font-medium text-foreground-2">{initials(name)}</span>
);

function TaskRow({ task, active, onActive }: { task: PlacedTask; active: boolean; onActive: Pointing['onActive'] }) {
  const setEmail = useSetEmailStatus(), setPromise = useSetPromise();
  const finish = () => {
    onActive(null);
    void (task.kind === 'email' ? setEmail(task, 'actioned') : setPromise(task.id, 'done'));
  };
  return (
    <div
      onPointerEnter={() => onActive(task.id)}
      onPointerLeave={() => onActive(null)}
      className={cn(row, 'transition-colors md:rounded-md', active && 'bg-muted')}
    >
      <RowTime at={task.start} placed />
      <Initials name={task.person} />
      <div className="min-w-0">
        {/* The link covers the row; the done button sits above it */}
        <Link to={path(task)} onFocus={() => onActive(task.id)} onBlur={() => onActive(null)} className="block truncate font-medium after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-foreground">{task.title}</Link>
        <p className="truncate text-sm text-foreground-2"><Note task={task} /></p>
      </div>
      <div className="relative flex items-center gap-1 text-sm text-foreground-3">
        <span className="tabular-nums max-sm:hidden">{task.minutes} min</span>
        {task.kind === 'chase' ? <span className="size-8 pointer-coarse:size-10" /> : (
          <Tooltip label="Done">
            <Button variant="ghost" size="icon-sm" aria-label={`Mark done: ${task.title}`} onClick={finish}><CheckIcon /></Button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function FitList({ fit, stale, active, onActive }: { fit: Fit; stale: boolean } & Pointing) {
  const note = fit.inMeeting ? `You are in ${fit.inMeeting.title} until ${time(fit.inMeeting.until)}`
    : fit.items.length === 0 ? (fit.cutShortBy ? `${fit.cutShortBy.title} starts at ${time(fit.cutShortBy.start)}, and nothing fits before it` : 'Nothing needs you right now')
    : `${fit.used} of ${fit.available} minutes${fit.cutShortBy ? `, before ${fit.cutShortBy.title} at ${time(fit.cutShortBy.start)}` : ''}`;
  return (
    <div aria-busy={stale} className={cn('mt-2 transition-opacity', stale && 'opacity-50')}>
      <ol>
        {fit.items.map((t) => (
          <li key={t.id} className="border-b">
            <Link
              to={path(t)}
              onPointerEnter={() => onActive(t.id)}
              onPointerLeave={() => onActive(null)}
              className={cn('-mx-2 my-0.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-sm px-2 py-2 transition-colors', active === t.id && 'bg-muted')}
            >
              <span className="truncate font-medium">{t.title}</span>
              <span className="text-sm text-foreground-3">{t.minutes} min</span>
              <span className="col-span-2 truncate text-sm text-foreground-2"><Note task={t} /></span>
            </Link>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="pt-3 text-sm text-foreground-2">{note}</p>
    </div>
  );
}

const Loading = () => (
  <Page>
    <div role="status" aria-label="Loading your day" className="animate-in fade-in-0 fill-mode-backwards delay-150">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-80 max-w-full" />
      <Skeleton className="mt-8 h-20" />
      <div className="mt-12 grid gap-16 lg:grid-cols-[minmax(0,1fr)_288px]">
        <div className="grid gap-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        <Skeleton className="h-52" />
      </div>
    </div>
  </Page>
);
