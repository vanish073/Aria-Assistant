import type { ReactNode } from 'react';
import { Failed, Page, PageHeader } from '@/components/states';
import { Skeleton } from '@/components/ui/skeleton';
import { number, when } from '@/lib/format';
import { useAudit, useJobs, useOverview } from '@/lib/queries';
import type { Label } from '@/lib/types';
import { cn } from '@/lib/utils';

// Plain words for what the audit log records
const ACTIONS: [RegExp, string][] = [
  [/^LOGIN$/, 'Signed in'], [/^BATCH_TRIAGE$/, 'AI sorted new mail'],
  [/emails\/sync/, 'Fetched mail'], [/calendar\/sync/, 'Fetched calendar'], [/calendar\/events/, 'Booked a meeting'],
  [/copilot\/chat/, 'Asked Aria a question'], [/copilot\/summarize/, 'Summarized an email'], [/emails\/[^/]+\/urgent/, 'Marked an email urgent'],
  [/emails\/[^/]+\/status/, 'Moved an email'], [/promises\//, 'Updated a promise'], [/api\/rules/, 'Changed a rule'], [/logout/, 'Signed out'],
];
const JOBS: Record<string, string> = { email_batch: 'Sort mail', calendar_sync: 'Fetch calendar' };
const STATUS: Record<string, string> = { completed: 'Finished', failed: 'Failed', running: 'Running' };
const KINDS: Label[] = ['urgent', 'action', 'meeting', 'info', 'newsletter', 'spam'];

export function Activity() {
  const overview = useOverview(), audit = useAudit(), jobs = useJobs();
  const o = overview.data;
  const most = Math.max(1, ...KINDS.map((k) => Number(o?.emails[k] ?? 0)));
  return (
    <Page>
      <PageHeader title="Activity">What Aria has done, and what it used</PageHeader>
      {overview.error && !o ? <Failed error={overview.error} retry={overview.refetch} /> : (
        <dl className="mt-6 grid grid-cols-2 gap-y-5 border-y py-4 lg:grid-cols-4">
          <Figure name="Open emails sorted" value={o && `${number(o.emails.triaged)} of ${number(o.emails.total)}`} />
          <Figure name="Meetings booked by Aria" value={o && number(o.calendar.ai_scheduled)} />
          <Figure name="AI tokens for sorting" value={o && number(o.tokens.total_tokens)} />
          <Figure name="Average AI response" value={o && (o.tokens.avg_latency_ms ? `${(o.tokens.avg_latency_ms / 1000).toFixed(1)} s` : 'None yet')} />
        </dl>
      )}
      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <section aria-labelledby="kinds">
          <h2 id="kinds" className="mb-2 text-md">Open mail by kind</h2>
          <ul>
            {KINDS.map((k) => {
              const n = Number(o?.emails[k] ?? 0);
              return (
                <li key={k} className="grid h-9 grid-cols-[96px_minmax(0,1fr)_32px] items-center gap-3">
                  <span className="capitalize text-foreground-2">{k}</span>
                  <span className="h-2"><i className={cn('block h-full min-w-0.5 rounded-xs', k === 'urgent' && n ? 'bg-accent' : 'bg-foreground-3/45')} style={{ width: `${(n / most) * 100}%` }} /></span>
                  <span className="text-right">{o ? n : ''}</span>
                </li>
              );
            })}
          </ul>
          <h2 className="mb-1 mt-8 text-md">Background jobs</h2>
          <Log query={jobs} empty="No jobs yet">
            {jobs.data?.map((j) => (
              <Entry key={j.id} at={j.started_at}>
                {JOBS[j.job_type] ?? j.job_type}
                <span className={j.status === 'failed' ? 'text-danger' : 'text-foreground-3'}>, {(STATUS[j.status] ?? j.status).toLowerCase()}{j.duration_ms != null && ` in ${(j.duration_ms / 1000).toFixed(1)} s`}{j.error_message && `: ${j.error_message}`}</span>
              </Entry>
            ))}
          </Log>
        </section>
        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-1 text-md">Recent</h2>
          <Log query={audit} empty="Nothing yet">
            {audit.data?.map((a) => <Entry key={a.id} at={a.created_at}>{ACTIONS.find(([re]) => re.test(a.action))?.[1] ?? a.action}</Entry>)}
          </Log>
        </section>
      </div>
    </Page>
  );
}

const Figure = ({ name, value }: { name: string; value?: string }) => (
  <div className="pr-4">
    <dt className="text-sm text-foreground-2">{name}</dt>
    <dd className="mt-0.5 text-xl font-medium">{value ?? <Skeleton className="mt-1 h-6 w-16" />}</dd>
  </div>
);

function Log({ query, empty, children }: { query: { data?: unknown[]; error: unknown; refetch: () => void }; empty: string; children: ReactNode }) {
  if (query.error && !query.data) return <Failed error={query.error} retry={query.refetch} />;
  if (!query.data) return <Skeleton className="mt-2 h-40" />;
  return query.data.length ? <ul>{children}</ul> : <p className="py-2 text-foreground-2">{empty}</p>;
}

const Entry = ({ at, children }: { at: string | null; children: ReactNode }) => (
  <li className="flex justify-between gap-4 border-b py-2 last:border-b-0"><span className="min-w-0 wrap-anywhere">{children}</span>{at && <time dateTime={at} className="shrink-0 text-sm text-foreground-3">{when(at)}</time>}</li>
);
