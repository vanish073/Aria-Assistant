import { useCallback } from 'react';
import { keepPreviousData, QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, message } from './api';
import { dayKey, TZ } from './format';
import type { AuditEntry, CalendarEvent, Email, EmailDetail, EmailStatus, Job, Overview, Plan, Promised, Rule, User } from './types';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, refetchInterval: 60_000, retry: 1 } },
});

type EmailList = { emails: Email[]; total: number };

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me'), staleTime: Infinity, refetchInterval: false });
// While the AI is sorting new mail, look more often so the list fills in as it works
const whileSorting = 4_000;
export const useOverview = () =>
  useQuery({ queryKey: ['overview'], queryFn: () => api<Overview>('/api/analytics/overview'), refetchInterval: (q) => (Number(q.state.data?.emails.pending) ? whileSorting : 60_000) });
export const useEmails = (status: string, label: string) =>
  useQuery({
    queryKey: ['emails', status, label],
    queryFn: () => api<EmailList>(`/api/emails?limit=200&status=${status}&label=${label}`),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.emails.some((e) => e.status === 'pending') ? whileSorting : 60_000),
  });
export const useEmail = (id?: string) =>
  useQuery({ queryKey: ['email', id], queryFn: () => api<EmailDetail>(`/api/emails/${encodeURIComponent(id!)}`), enabled: Boolean(id) });
export const usePlan = (minutes: number) =>
  useQuery({ queryKey: ['plan', minutes], queryFn: () => api<Plan>(`/api/plan?tz=${encodeURIComponent(TZ)}&minutes=${minutes}`), placeholderData: keepPreviousData });
export const usePromises = () => useQuery({ queryKey: ['promises'], queryFn: () => api<Promised[]>('/api/promises') });
export const useRules = () => useQuery({ queryKey: ['rules'], queryFn: () => api<Rule[]>('/api/rules') });
export const useWeek = () => {
  const today = dayKey(Date.now());
  return useQuery({
    queryKey: ['calendar', today],
    queryFn: () => {
      const from = new Date(`${today}T00:00`);
      const to = new Date(from);
      to.setDate(to.getDate() + 7);
      return api<CalendarEvent[]>(`/api/calendar?${new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })}`);
    },
  });
};
export const useAudit = () => useQuery({ queryKey: ['audit'], queryFn: () => api<AuditEntry[]>('/api/analytics/audit?limit=12') });
export const useJobs = () => useQuery({ queryKey: ['jobs'], queryFn: () => api<Job[]>('/api/jobs?limit=6') });

/** Anything the user does can move priorities, the plan and the counts, so refresh it all */
export const refreshAll = (client: QueryClient) => client.invalidateQueries({ predicate: (q) => !['me', 'availability', 'preview'].includes(String(q.queryKey[0])) });

const isList = (q: { queryKey: readonly unknown[] }) => ['emails', 'plan', 'promises'].includes(String(q.queryKey[0]));

/**
 * Do something, say so, and offer to undo it. Resolves to false when it failed.
 * `hide` removes the item from the screen at once; a failure puts it back.
 */
export function useAct() {
  const client = useQueryClient();
  return useCallback(async ({ run, undo, done, hide }: { run: () => Promise<unknown>; undo?: () => Promise<unknown>; done: string; hide?: string }) => {
    const before = hide ? client.getQueriesData<unknown>({ predicate: isList }) : [];
    if (hide) {
      await client.cancelQueries({ predicate: isList }); // an answer already on its way would bring the item back
      for (const [key, data] of before) client.setQueryData(key, without(data, hide));
    }
    try {
      await run();
    } catch (e) {
      for (const [key, data] of before) client.setQueryData(key, data);
      toast.error(message(e));
      return false;
    }
    void refreshAll(client);
    toast(done, undo && {
      duration: 8_000,
      action: { label: 'Undo', onClick: () => void undo().then(() => refreshAll(client), (e) => toast.error(message(e))) },
    });
    return true;
  }, [client]);
}

function without(data: unknown, id: string): unknown {
  const keep = (x: { id: string }) => x.id !== id;
  if (Array.isArray(data)) return data.filter(keep);
  if (data && typeof data === 'object' && 'emails' in data) return { ...data, emails: (data as EmailList).emails.filter(keep) };
  if (data && typeof data === 'object' && 'tasks' in data) {
    const plan = data as Plan;
    return { ...plan, tasks: plan.tasks.filter(keep), fit: plan.fit && { ...plan.fit, items: plan.fit.items.filter(keep) } };
  }
  return data;
}

const DONE: Record<EmailStatus, string> = { actioned: 'Done', archived: 'Archived in Aria. It stays in Gmail', triaged: 'Back in your inbox', pending: 'Back in your inbox' };

export function useSetEmailStatus() {
  const act = useAct();
  return useCallback((email: { id: string; status?: EmailStatus }, status: EmailStatus) => {
    const set = (value: EmailStatus) => api(`/api/emails/${email.id}/status`, { method: 'PATCH', body: { status: value } });
    return act({ run: () => set(status), undo: () => set(email.status ?? 'triaged'), done: DONE[status], hide: email.id });
  }, [act]);
}

export function useSetPromise() {
  const act = useAct();
  return useCallback((id: string, status: 'done' | 'dismissed') => {
    const set = (value: string) => api(`/api/promises/${id}`, { method: 'PATCH', body: { status: value } });
    return act({ run: () => set(status), undo: () => set('open'), done: status === 'done' ? 'Settled' : 'Removed', hide: id });
  }, [act]);
}
