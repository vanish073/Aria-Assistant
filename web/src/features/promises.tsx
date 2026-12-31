import { CheckIcon, CopyIcon, EllipsisIcon, ExternalLinkIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Highlight } from '@/components/highlight';
import { Empty, Failed, Page, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { dayShort, due, gmailLink } from '@/lib/format';
import { useMe, usePromises, useSetPromise } from '@/lib/queries';
import type { Promised } from '@/lib/types';

export function Promises() {
  const { data, error, refetch } = usePromises();
  const mine = data?.filter((p) => p.direction === 'mine') ?? [], theirs = data?.filter((p) => p.direction === 'theirs') ?? [];
  return (
    <Page>
      <PageHeader title="Promises">Found in your mail, in the words they were made</PageHeader>
      {error && !data ? <Failed error={error} retry={refetch} /> : (
        <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          <Column title="You owe" list={data && mine} empty="No open promises" note="Nothing found in the mail you sent in the last 30 days" />
          <Column title="Owed to you" list={data && theirs} empty="Nobody owes you anything" note="Promises in mail you receive will appear here" />
        </div>
      )}
      <p className="mt-10 max-w-prose text-sm text-foreground-3">Simple rules on your Aria server find these, so some will be missed. Mail you send never goes to the AI, and only the sentence shown here is kept.</p>
    </Page>
  );
}

function Column({ title, list, empty, note }: { title: string; list?: Promised[]; empty: string; note: string }) {
  return (
    <section aria-label={title}>
      <h2 className="flex justify-between border-b pb-2 text-md">{title}{list && list.length > 0 && <span className="text-foreground-3">{list.length}</span>}</h2>
      {!list ? <div role="status" aria-label="Loading" className="grid animate-in gap-6 pt-5 fade-in-0 fill-mode-backwards delay-150">{[0, 1].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        : list.length ? <ul>{list.map((p) => <Item key={p.id} promise={p} />)}</ul>
        : <Empty title={empty}>{note}</Empty>}
    </section>
  );
}

function Item({ promise: p }: { promise: Promised }) {
  const { data: me } = useMe();
  const settle = useSetPromise();
  const d = due(p.due), mine = p.direction === 'mine';

  const copyReminder = async () => {
    const first = (p.person_name ?? '').split(' ')[0];
    const hello = first && !first.includes('@') ? ` ${first}` : '';
    try {
      await navigator.clipboard.writeText(`Hi${hello},\n\nOn ${dayShort(p.made_at)} you wrote: "${p.quote}"\n\nIs there any news on this?\n\nThanks`);
      toast('Reminder copied. Paste it into your reply');
    } catch { toast.error('Your browser blocked copying'); }
  };

  return (
    <li className="border-b py-4">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <p className="min-w-0 truncate"><span className="text-foreground-3">{mine ? 'To' : 'From'}</span> <span className="font-medium">{p.person_name || p.person_address}</span><span className="text-foreground-3">, {dayShort(p.made_at)}</span></p>
        <p className={d?.late ? 'shrink-0 text-danger' : 'shrink-0 text-foreground-2'}>{d ? d.text : 'No date given'}</p>
      </div>
      <blockquote className="mt-2 text-lg wrap-anywhere"><Highlight>{p.quote}</Highlight></blockquote>
      {p.moved_on && <p className="mt-2 text-sm text-foreground-2">{mine ? 'You have' : 'They have'} written since, so it may be settled</p>}
      <div className="mt-3 flex gap-2">
        <Button onClick={() => void settle(p.id, 'done')}><CheckIcon />{mine ? 'Kept' : 'Received'}</Button>
        {!mine && <Button onClick={copyReminder}><CopyIcon />Copy a reminder</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {me && <DropdownMenuItem asChild><a href={gmailLink(me.email, p.gmail_thread_id)} target="_blank" rel="noopener"><ExternalLinkIcon />Open in Gmail</a></DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => void settle(p.id, 'dismissed')}><XIcon />Not a promise</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
