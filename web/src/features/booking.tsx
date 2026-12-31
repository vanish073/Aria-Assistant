import { createContext, use, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { RadioGroup, RadioTile } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Segmented } from '@/components/ui/toggle-group';
import { api, message } from '@/lib/api';
import { dayShort, dayTime, time, TZ } from '@/lib/format';
import { refreshAll } from '@/lib/queries';

type Request = { title?: string; attendees?: string[]; duration?: number };
type Availability = { slots: { start: string; end: string }[]; hidden: string[] };

const LENGTHS = [['15', '15 min'], ['30', '30 min'], ['45', '45 min'], ['60', '1 hour']] as const;
type Length = (typeof LENGTHS)[number][0];

const BookingContext = createContext<(request: Request) => void>(() => {});
export const useBooking = () => use(BookingContext);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<{ n: number; data: Request }>({ n: 0, data: {} });
  const [open, setOpen] = useState(false);
  return (
    <BookingContext value={(data) => { setRequest((r) => ({ n: r.n + 1, data })); setOpen(true); }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-blocking title="Find a time" description="Nothing is booked until you press the button">
          <BookingForm key={request.n} request={request.data} close={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </BookingContext>
  );
}

function BookingForm({ request, close }: { request: Request; close: () => void }) {
  const client = useQueryClient();
  const [title, setTitle] = useState(request.title ?? '');
  const [who, setWho] = useState((request.attendees ?? []).join(', '));
  const [checked, setChecked] = useState(who); // calendars are checked when the field is left, not on every key
  const [length, setLength] = useState<Length>(LENGTHS.find(([v]) => Number(v) >= (request.duration ?? 30))?.[0] ?? '60');
  const [picked, setPicked] = useState('');
  const [missingTitle, setMissingTitle] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');

  const people = checked.split(',').map((s) => s.trim()).filter(Boolean);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['availability', length, people.join(',')],
    queryFn: () => api<Availability>(`/api/calendar/availability?${new URLSearchParams({ duration: length, attendees: people.join(','), tz: TZ })}`),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchInterval: false,
  });
  const slot = data?.slots.find((s) => s.start === picked);

  const submit = async () => {
    if (!title.trim()) { setMissingTitle(true); document.getElementById('book-title')?.focus(); return; }
    if (!slot || saving) return;
    setSaving(true);
    setFailure('');
    try {
      await api('/api/calendar/events', { method: 'POST', body: { title: title.trim(), startTime: slot.start, endTime: slot.end, attendeeEmails: people } });
      toast(`Booked for ${dayTime(slot.start)}${people.length ? '. Invite sent' : ''}`);
      void refreshAll(client);
      close();
    } catch (e) {
      setFailure(message(e));
      setSaving(false);
      void refetch();
    }
  };

  return (
    <form noValidate className="grid gap-4 p-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Field label="Title" hint={missingTitle ? 'Give it a title' : undefined}>
        <Input id="book-title" maxLength={200} value={title} aria-invalid={missingTitle || undefined} onChange={(e) => { setTitle(e.target.value); setMissingTitle(false); }} />
      </Field>
      <Field label="With">
        <Input
          value={who}
          placeholder="Email addresses, separated by commas"
          autoComplete="off"
          onChange={(e) => setWho(e.target.value)}
          onBlur={() => { if (who !== checked) { setChecked(who); setPicked(''); } }}
        />
      </Field>
      <div className="grid gap-1.5 text-sm">
        <span className="text-foreground-2">Length</span>
        <Segmented aria-label="Length" value={length} options={LENGTHS} onValueChange={(v) => { setLength(v); setPicked(''); }} />
      </div>
      <div className="grid gap-1.5 text-sm">
        <span id="book-times" className="text-foreground-2">{people.length && data && !data.hidden.length ? 'Times that work for everyone' : 'Times you are free'}</span>
        <div className="min-h-44" aria-live="polite">
          {error ? <p className="text-danger">{message(error)}</p>
            : !data || isFetching && !slot ? <div role="status" aria-label="Checking calendars" className="grid grid-cols-2 gap-2">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-13.5 rounded-md" />)}</div>
            : data.slots.length === 0 ? <p className="text-foreground-2">No free time in the next 7 days. Try a shorter meeting</p>
            : (
              <RadioGroup aria-labelledby="book-times" value={picked} onValueChange={setPicked} className="grid grid-cols-2 gap-2">
                {data.slots.map((s) => (
                  <RadioTile key={s.start} value={s.start}><span className="block font-medium">{time(s.start)}</span><span className="block text-xs opacity-75">{dayShort(s.start)}</span></RadioTile>
                ))}
              </RadioGroup>
            )}
          {data && data.hidden.length > 0 && <p className="mt-2 text-foreground-2 wrap-anywhere">Can’t see the calendar of {data.hidden.join(', ')}</p>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p role="alert" className="text-sm text-danger">{failure}</p>
        <Button type="submit" variant="primary" size="md" disabled={!slot || saving}>{saving ? 'Booking' : !slot ? 'Pick a time' : people.length ? 'Book and email invite' : 'Book'}</Button>
      </div>
    </form>
  );
}
