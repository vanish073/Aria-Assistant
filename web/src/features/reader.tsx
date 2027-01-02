import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArchiveIcon, ArrowDownIcon, ArrowUpIcon, CalendarPlusIcon, CheckIcon, ChevronLeftIcon, ExternalLinkIcon, InboxIcon, LoaderCircleIcon } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Highlight } from '@/components/highlight';
import { Failed, Kbd } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioDot, RadioGroup } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/ui/tooltip';
import { useBooking } from '@/features/booking';
import { api, message } from '@/lib/api';
import { dayTime, due, gmailLink, plural } from '@/lib/format';
import { useShortcuts } from '@/lib/hooks';
import { useAct, useEmail, useMe, useSetEmailStatus } from '@/lib/queries';
import type { Direction, EmailDetail, EmailStatus, RulePreview, Scope } from '@/lib/types';

const PUBLIC_MAIL = /^(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton|protonmail|rediffmail)\./;

export function Reader({ id, onLeave }: { id: string; onLeave: () => void }) {
  const { data: email, error, refetch } = useEmail(id);
  const { data: me } = useMe();
  const setStatus = useSetEmailStatus();
  const book = useBooking();

  const move = (status: EmailStatus) => {
    if (!email) return;
    onLeave();
    void setStatus(email, status);
  };
  const schedule = () => email && book({ title: (email.subject || 'Meeting').replace(/^((re|fwd?):\s*)+/i, ''), attendees: email.from_address ? [email.from_address] : [] });
  const closed = email?.status === 'actioned' || email?.status === 'archived';
  useShortcuts({ b: () => void schedule(), ...(!closed && { e: () => move('actioned'), a: () => move('archived') }) });

  if (error && !email) return <Failed error={error} retry={refetch} className="px-6" />;
  return (
    <article className="flex h-full flex-col">
      <div role="toolbar" aria-label="Email actions" className="flex items-center gap-2 border-b p-3 lg:px-6">
        <Button asChild variant="ghost" size="icon-sm" className="lg:hidden"><Link to="/inbox" aria-label="Back to inbox"><ChevronLeftIcon /></Link></Button>
        {closed
          ? <Button variant="primary" onClick={() => move('triaged')}><InboxIcon />Move to inbox</Button>
          : <>
            <Action label="Done" shortcut="E"><Button variant="primary" disabled={!email} onClick={() => move('actioned')}><CheckIcon />Done</Button></Action>
            <Action label="Archive" shortcut="A"><Button aria-label="Archive" disabled={!email} onClick={() => move('archived')}><ArchiveIcon /><span className="max-sm:hidden">Archive</span></Button></Action>
          </>}
        <Action label="Find a time" shortcut="B"><Button aria-label="Find a time" disabled={!email} onClick={schedule}><CalendarPlusIcon /><span className="max-sm:hidden">Find a time</span></Button></Action>
        {email && me && (
          <Button asChild variant="ghost" className="ml-auto">
            <a href={gmailLink(me.email, email.gmail_thread_id)} target="_blank" rel="noopener" aria-label="Open in Gmail"><span className="max-sm:hidden">Open in Gmail</span><ExternalLinkIcon /></a>
          </Button>
        )}
      </div>
      <div tabIndex={0} aria-label="Email" role="region" className="min-h-0 flex-1 overflow-y-auto focus-visible:-outline-offset-2">
        <div className="max-w-180 px-4 pb-16 pt-5 lg:px-6">{email ? <Content email={email} /> : <ReaderLoading />}</div>
      </div>
    </article>
  );
}

const Action = ({ label, shortcut, children }: { label: string; shortcut: string; children: ReactNode }) => (
  <Tooltip label={<>{label}<Kbd>{shortcut}</Kbd></>}>{children}</Tooltip>
);

function Content({ email: e }: { email: EmailDetail }) {
  const d = due(e.deadline);
  const steps = e.triage_actions ?? [];
  const at = e.key_line ? e.text.indexOf(e.key_line) : -1;
  return (
    <>
      <h1 className="text-xl wrap-anywhere">{e.subject || '(no subject)'}</h1>
      <p className="mt-1 text-sm text-foreground-2 wrap-anywhere">
        {e.from_name || e.from_address}{e.from_name && e.from_name !== e.from_address && <span className="text-foreground-3"> {e.from_address}</span>}
        <span className="text-foreground-3">, {dayTime(e.received_at)}</span>
      </p>

      <section aria-label="Why it ranks here" className="mt-5 rounded-lg bg-sunken">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <p className="min-w-0 flex-1 basis-64">
            <span className="font-medium">Priority {e.triage_priority}</span>
            <span className="text-foreground-2"> of 10. {sentence(e.priority_reasons) || 'Not judged yet'}</span>
            {e.status === 'pending' && <span className="text-foreground-2">. First guess, the AI has not read it yet</span>}
          </p>
          <div className="flex gap-1">
            <Teach email={e} direction="more" />
            <Teach email={e} direction="less" />
          </div>
        </div>
        {(e.triage_summary || d || steps.length > 0) && (
          <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-2 border-t px-4 py-3">
            {e.triage_summary && <Fact name="In short">{e.triage_summary}</Fact>}
            {d && <Fact name="Date"><span className={d.late ? 'text-danger' : undefined}>{d.text}</span></Fact>}
            {steps.length > 0 && <Fact name="Next">{steps.length === 1 ? steps[0] : <ol className="list-inside list-decimal">{steps.map((s) => <li key={s}>{s}</li>)}</ol>}</Fact>}
          </dl>
        )}
        <Summary email={e} />
      </section>

      <div className="mt-6 whitespace-pre-wrap text-md wrap-anywhere">
        {at < 0 ? e.text : <>{e.text.slice(0, at)}<Highlight>{e.key_line}</Highlight>{e.text.slice(at + e.key_line!.length)}</>}
      </div>
    </>
  );
}

const sentence = (reasons: string[] | null) => (reasons ?? []).map((r, i) => (i ? r.charAt(0).toLowerCase() + r.slice(1) : r)).join(', ');
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt className="text-foreground-3">{name}</dt><dd className="wrap-anywhere">{children}</dd></>;

/** A longer summary costs an AI call, so it only runs when asked for. The server keeps the answer. */
function Summary({ email }: { email: EmailDetail }) {
  const client = useQueryClient();
  const [reading, setReading] = useState(false);
  const read = async () => {
    setReading(true);
    try {
      const { summary } = await api<{ summary: string }>(`/api/copilot/summarize/${email.id}`, { method: 'POST' });
      client.setQueryData(['email', email.id], (old?: EmailDetail) => old && { ...old, detail_summary: summary });
    } catch (e) { toast.error(message(e)); }
    setReading(false);
  };
  return (
    <div className="border-t">
      {email.detail_summary
        ? <p className="whitespace-pre-wrap px-4 py-3 text-foreground-2 wrap-anywhere">{email.detail_summary}</p>
        : <div className="p-2"><Button variant="ghost" aria-busy={reading} onClick={read}>{reading && <LoaderCircleIcon className="animate-spin" />}{reading ? 'Reading the email' : 'Summarize the full email'}</Button></div>}
    </div>
  );
}

// ── Teach Aria: see what would move, then apply ───────────────────
type Choice = Scope | 'once';

function Teach({ email, direction }: { email: EmailDetail; direction: Direction }) {
  const [open, setOpen] = useState(false);
  const up = direction === 'more', label = up ? 'Should be higher' : 'Should be lower';
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost">{up ? <ArrowUpIcon /> : <ArrowDownIcon />}{up ? 'Higher' : 'Lower'}</Button>
      </PopoverTrigger>
      <PopoverContent align="end" data-blocking className="w-96 max-w-[calc(100vw-1.5rem)]" aria-label={label}>
        <TeachForm email={email} direction={direction} close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function TeachForm({ email, direction, close }: { email: EmailDetail; direction: Direction; close: () => void }) {
  const act = useAct();
  const address = (email.from_address ?? '').toLowerCase(), domain = address.split('@')[1] ?? '';
  const options: [Choice, string, string][] = [];
  if (address) options.push(['sender', address, `Everything from ${address}`]);
  if (domain && !PUBLIC_MAIL.test(domain)) options.push(['domain', domain, `Everyone at ${domain}`]);
  options.push(['label', email.triage_label, `All ${email.triage_label} mail`]);
  if (direction === 'more' && !email.signals?.userMarked) options.push(['once', '', 'Only this email, as urgent']);

  const [choice, setChoice] = useState<Choice>(options[0]![0]);
  const value = options.find(([c]) => c === choice)![1];
  const preview = useQuery({
    queryKey: ['preview', choice, value, direction],
    queryFn: () => api<RulePreview>(`/api/rules/preview?${new URLSearchParams({ scope: choice, value, direction })}`),
    enabled: choice !== 'once',
    staleTime: 0,
    gcTime: 0,
    refetchInterval: false,
  });
  const [saving, setSaving] = useState(false);
  const atLimit = preview.data && preview.data.points === preview.data.previous;

  const apply = async () => {
    setSaving(true);
    const set = (points: number) => api('/api/rules', { method: 'POST', body: { scope: choice, value, points } });
    const ok = choice === 'once'
      ? await act({ run: () => api(`/api/emails/${email.id}/urgent`, { method: 'POST' }), done: 'Marked urgent' })
      : preview.data && await act({ run: () => set(preview.data.points), undo: () => set(preview.data.previous), done: 'Aria will follow that from now on' });
    setSaving(false);
    if (ok) close();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void apply(); }}>
      <p id="teach-title" className="mb-2 font-medium">What should be {direction === 'more' ? 'higher' : 'lower'}?</p>
      <RadioGroup aria-labelledby="teach-title" value={choice} onValueChange={(v) => setChoice(v as Choice)}>
        {options.map(([c, , text]) => (
          <label key={c} className="flex min-h-8 items-center gap-2.5 py-1 text-sm wrap-anywhere pointer-coarse:min-h-10"><RadioDot value={c} />{text}</label>
        ))}
      </RadioGroup>
      <div aria-live="polite" className="mt-2 min-h-24 border-t pt-3 text-sm">
        {choice === 'once' ? <p className="text-foreground-2">This email goes to the top. Nothing else changes, now or later</p>
          : preview.error ? <p className="text-danger">{message(preview.error)}</p>
          : !preview.data ? <div className="grid gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4" /><Skeleton className="h-4" /></div>
          : <Changes preview={preview.data} atLimit={Boolean(atLimit)} />}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={saving || (choice !== 'once' && (!preview.data || atLimit))}>Apply</Button>
      </div>
    </form>
  );
}

function Changes({ preview: { changes }, atLimit }: { preview: RulePreview; atLimit: boolean }) {
  if (!changes.length) return <p className="text-foreground-2">{atLimit ? 'This rule is already as strong as it goes' : 'No open email would move now. New mail will follow the rule'}</p>;
  return (
    <>
      <table className="w-full table-fixed">
        <thead className="text-left text-foreground-3"><tr><th className="pb-1 font-normal">{plural(changes.length, 'email')} would move</th><th className="w-12 pb-1 text-right font-normal">Now</th><th className="w-14 pb-1 text-right font-normal">After</th></tr></thead>
        <tbody>
          {changes.slice(0, 5).map((c) => (
            <tr key={c.id}><td className="truncate py-1">{c.subject || '(no subject)'}</td><td className="text-right text-foreground-3">{c.from}</td><td className="text-right"><Highlight className="px-1.5">{c.to}</Highlight></td></tr>
          ))}
        </tbody>
      </table>
      {changes.length > 5 && <p className="pt-1 text-foreground-3">and {changes.length - 5} more</p>}
    </>
  );
}

const ReaderLoading = () => (
  <div role="status" aria-label="Loading email" className="animate-in fade-in-0 fill-mode-backwards delay-150">
    <Skeleton className="h-7 w-3/5" /><Skeleton className="mt-2 h-4 w-2/5" /><Skeleton className="mt-5 h-40 rounded-lg" />
    <div className="mt-6 grid gap-3"><Skeleton className="h-4 w-1/5" /><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /></div>
  </div>
);
