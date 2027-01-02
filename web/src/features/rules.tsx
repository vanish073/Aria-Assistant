import { InboxIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Empty, Failed, Page, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { useAct, useRules } from '@/lib/queries';
import type { Rule } from '@/lib/types';

const who = (r: Rule) =>
  r.scope === 'sender' ? <>Mail from <b className="font-medium">{r.value}</b></>
  : r.scope === 'domain' ? <>Mail from anyone at <b className="font-medium">{r.value}</b></>
  : <>All <b className="font-medium">{r.value}</b> mail</>;

export function Rules() {
  const { data: rules, error, refetch } = useRules();
  const act = useAct();
  const remove = ({ scope, value, points }: Rule) => {
    const set = (p: number) => api('/api/rules', { method: 'POST', body: { scope, value, points: p } });
    void act({ run: () => set(0), undo: () => set(points), done: 'Rule removed' });
  };
  return (
    <Page className="max-w-200 md:ml-0">
      <PageHeader title="Rules">What you have taught Aria about what matters</PageHeader>
      <div className="mt-6 border-t">
        {error && !rules ? <Failed error={error} retry={refetch} />
          : !rules ? <div role="status" aria-label="Loading" className="grid animate-in gap-4 pt-4 fade-in-0 fill-mode-backwards delay-150"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
          : rules.length === 0 ? (
            <Empty title="No rules yet" action={<Button asChild><Link to="/inbox"><InboxIcon />Open the inbox</Link></Button>}>
              Open an email and press Higher or Lower. You will see what else would move before anything changes
            </Empty>
          ) : (
            <ul>
              {rules.map((r) => (
                <li key={`${r.scope}:${r.value}`} className="flex items-center justify-between gap-4 border-b py-3">
                  <div className="min-w-0">
                    <p className="wrap-anywhere">{who(r)} matters {Math.abs(r.points) > 30 && 'much '}{r.points > 0 ? 'more' : 'less'}</p>
                    <p className="text-sm text-foreground-2">Applies to {plural(r.matches, 'open email')}</p>
                  </div>
                  <Button onClick={() => remove(r)}>Remove</Button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Page>
  );
}
