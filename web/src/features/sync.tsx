import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, message } from '@/lib/api';
import { refreshAll } from '@/lib/queries';

type Sync = { syncing: boolean; syncedAt: number | null; sync: () => Promise<void> };
const SyncContext = createContext<Sync>({ syncing: false, syncedAt: null, sync: async () => {} });
export const useSync = () => use(SyncContext);

export function SyncProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const busy = useRef(false), checked = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    const results = await Promise.allSettled([api('/api/emails/sync', { method: 'POST' }), api('/api/calendar/sync', { method: 'POST' })]);
    const failed = results.flatMap((r, i) => (r.status === 'rejected' ? [`${['Mail', 'Calendar'][i]} did not sync: ${message(r.reason)}`] : []));
    if (failed.length) toast.error(failed.join('. '));
    else setSyncedAt(Date.now());
    await refreshAll(client);
    busy.current = false;
    setSyncing(false);
  }, [client]);

  // First visit: fetch the inbox now instead of waiting for the next background sync.
  // Asks the server without the open filter, so a cleared inbox does not count as a first visit.
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    const any = (status: string) => api<{ total: number }>(`/api/emails?limit=1&status=${status}`).then((r) => r.total);
    void Promise.all(['', 'actioned', 'archived'].map(any)).then((totals) => { if (totals.every((t) => !t)) void sync(); }, () => { /* the page shows its own error */ });
  }, [sync]);

  return <SyncContext value={{ syncing, syncedAt, sync }}>{children}</SyncContext>;
}
