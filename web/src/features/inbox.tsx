import { Fragment, useEffect, useRef, useState } from 'react';
import { InboxIcon, MousePointerClickIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { Empty, Failed, Kbd } from '@/components/states';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Segmented } from '@/components/ui/toggle-group';
import { Reader } from '@/features/reader';
import { useSync } from '@/features/sync';
import { due, when } from '@/lib/format';
import { useShortcuts } from '@/lib/hooks';
import { useEmails } from '@/lib/queries';
import type { Email } from '@/lib/types';
import { cn } from '@/lib/utils';

const SHOW = [['open', 'Open'], ['actioned', 'Done'], ['archived', 'Archived']] as const;
const KINDS = [['all', 'All kinds'], ['urgent', 'Urgent'], ['action', 'Action'], ['meeting', 'Meeting'], ['info', 'Info'], ['newsletter', 'Newsletter'], ['spam', 'Spam']] as const;
const BANDS = [['Now', 1, 3], ['Soon', 4, 6], ['Later', 7, 10]] as const;

export function Inbox() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [show, setShow] = useState<(typeof SHOW)[number][0]>('open');
  const [kind, setKind] = useState('all');
  const { data, error, refetch, isPlaceholderData } = useEmails(show === 'open' ? '' : show, kind === 'all' ? '' : kind);
  const { syncing } = useSync();
  const emails = data?.emails ?? [];
  const at = emails.findIndex((e) => e.id === id);

  const open = (email?: Email) => void navigate(email ? `/inbox/${email.id}` : '/inbox');
  const step = (by: number) => { if (emails.length) open(emails[at < 0 ? 0 : Math.min(emails.length - 1, Math.max(0, at + by))]); };
  useShortcuts({ j: () => step(1), ArrowDown: () => step(1), k: () => step(-1), ArrowUp: () => step(-1) });

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] lg:grid-cols-[372px_minmax(0,1fr)]">
      <section aria-label="Email list" className={cn('flex min-h-0 flex-col border-r', id && 'max-lg:hidden')}>
        <h1 className="sr-only">Inbox</h1>
        <div className="flex items-center gap-2 border-b p-3">
          <Segmented aria-label="Show" value={show} options={SHOW} onValueChange={setShow} className="flex-1" />
          <Select aria-label="Kind of email" value={kind} onValueChange={setKind} options={KINDS} className="w-30" />
        </div>
        <div className={cn('min-h-0 flex-1 overflow-y-auto px-2 pb-4 transition-opacity', isPlaceholderData && 'opacity-50')}>
          {error && !data ? <Failed error={error} retry={refetch} className="px-2" />
            : !data ? <ListLoading />
            : emails.length ? BANDS.map(([name, from, to]) => {
              const some = emails.filter((e) => e.triage_priority >= from && e.triage_priority <= to);
              return some.length > 0 && (
                <section key={name} aria-labelledby={`band-${name}`}>
                  <h2 id={`band-${name}`} className="sticky top-0 z-10 flex justify-between bg-background px-2 pb-1.5 pt-3 text-sm text-foreground-3">{name}<span>{some.length}</span></h2>
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">{some.map((e) => <Row key={e.id} email={e} current={e.id === id} />)}</ul>
                </section>
              );
            })
            : syncing ? <Empty icon={InboxIcon} title="Fetching your mail" className="px-2">This takes a few seconds the first time</Empty>
            : show !== 'open' || kind !== 'all' ? <Empty icon={InboxIcon} title="Nothing here" className="px-2">No email matches what you are showing</Empty>
            : <Empty icon={InboxIcon} title="Your inbox is clear" className="px-2">New mail arrives here every few minutes</Empty>}
        </div>
      </section>
      <div className={cn('min-h-0 min-w-0', !id && 'max-lg:hidden')}>
        {/* A finished email makes way for the next one */}
        {id ? <Reader key={id} id={id} onLeave={() => open(emails[at + 1] ?? emails[at - 1])} /> : (
          <div className="grid h-full place-items-center p-8">
            <Empty icon={MousePointerClickIcon} title="Pick an email">
              <p>You will see why it ranks where it does, with the line that matters marked</p>
              <dl className="mt-5 grid w-fit grid-cols-[auto_auto] items-center gap-x-4 gap-y-2">
                {[[['J', 'K'], 'Next and previous'], [['E'], 'Done'], [['A'], 'Archive'], [['B'], 'Find a time']].map(([keys, what]) => (
                  <Fragment key={String(what)}><dt className="flex gap-1">{(keys as string[]).map((k) => <Kbd key={k}>{k}</Kbd>)}</dt><dd>{what}</dd></Fragment>
                ))}
              </dl>
            </Empty>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ email: e, current }: { email: Email; current: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const d = due(e.deadline);
  useEffect(() => { if (current) ref.current?.scrollIntoView({ block: 'nearest' }); }, [current]);
  return (
    <li>
      <Link ref={ref} to={`/inbox/${e.id}`} aria-current={current || undefined} className="block scroll-my-10 rounded-md px-2 py-2 transition-colors hover:bg-muted focus-visible:-outline-offset-2 aria-[current]:bg-muted">
        <span className="flex items-baseline justify-between gap-3 text-sm text-foreground-2">
          <span className="truncate">{e.from_name || e.from_address || 'Unknown sender'}</span>
          <time dateTime={e.received_at} className="shrink-0 text-xs text-foreground-3">{when(e.received_at)}</time>
        </span>
        <span className="block truncate font-medium">{e.subject || '(no subject)'}</span>
        <span className="block truncate text-sm text-foreground-2">
          {d && d.days <= 3 && <span className={d.late ? 'text-danger' : 'text-foreground'}>{d.text}. </span>}
          {e.triage_summary || e.snippet}
        </span>
      </Link>
    </li>
  );
}

const ListLoading = () => (
  <div role="status" aria-label="Loading email" className="grid animate-in gap-5 px-2 pt-5 fade-in-0 fill-mode-backwards delay-150">
    {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="grid gap-2"><Skeleton className="h-3 w-2/5" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3" /></div>)}
  </div>
);
