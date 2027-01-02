import { createContext, Fragment, use, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import {
  ArrowUpIcon, CalendarClockIcon, CheckIcon, ChevronRightIcon, CopyIcon, InboxIcon, ListChecksIcon, LoaderCircleIcon, Maximize2Icon, MessageSquareTextIcon, NotebookTextIcon, RotateCwIcon, SquareIcon, SquarePenIcon, XIcon, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/brand';
import { Kbd } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tooltip } from '@/components/ui/tooltip';
import { useBooking } from '@/features/booking';
import { api, message } from '@/lib/api';
import { number, plural, TZ } from '@/lib/format';
import { useCycle, useMediaQuery } from '@/lib/hooks';
import { refreshAll } from '@/lib/queries';
import type { AgentStep, ChatAction, ChatReply } from '@/lib/types';
import { cn } from '@/lib/utils';

type Entry = {
  id: number;
  from: 'you' | 'aria';
  text: string;
  actions?: ChatAction[];
  /** A reply Aria wrote for you to paste into Gmail */
  draft?: { subject: string; body: string };
  note?: string;
  /** The question to ask again when this answer failed */
  failed?: string;
  /** Not shown yet: the text is written out once */
  fresh?: boolean;
  /** What Aria looked up to answer */
  steps?: AgentStep[];
  /** The user stopped this answer */
  stopped?: boolean;
};
type Progress = AgentStep & { id: number; running: boolean };

/** These four are answered from stored results, without an AI call */
export const QUICK: [question: string, icon: LucideIcon][] = [
  ['Summarize today', NotebookTextIcon],
  ['What should I do first?', ListChecksIcon],
  ['When is my next meeting?', CalendarClockIcon],
  ['Inbox status', InboxIcon],
];

type Ask = {
  open: boolean;
  setOpen: (open: boolean | ((o: boolean) => boolean)) => void;
  ask: (question: string) => void;
  retry: (entry: Entry) => void;
  /** Starts a new conversation */
  reset: () => void;
  log: Entry[];
  waiting: boolean;
  /** Steps of the answer being worked on */
  progress: Progress[];
  /** Stops the answer being worked on */
  stop: () => void;
  add: (entry: Omit<Entry, 'id'>) => void;
  shown: (id: number) => void;
};
const AskContext = createContext<Ask>({ open: false, setOpen: () => {}, ask: () => {}, retry: () => {}, reset: () => {}, log: [], waiting: false, progress: [], stop: () => {}, add: () => {}, shown: () => {} });
export const useAsk = () => use(AskContext);

/** Examples that cycle in an empty question box, the kind of question the agent can work through */
const EXAMPLES = [
  'Ask about your mail or calendar',
  'Who is waiting on a reply from me?',
  'What is due before Friday?',
  'Find 30 minutes for a call this week',
  'Which emails can I archive?',
  'What did the bank send this month?',
];

/** Shown over an empty box: the next example slides up into place. The box keeps a plain placeholder for screen readers. */
function Examples({ show, className }: { show: boolean; className?: string }) {
  const at = useCycle(EXAMPLES.length, show, 3500);
  if (!show) return null;
  return (
    <span aria-hidden className={cn('pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden text-foreground-3', className)}>
      <span key={at} className="truncate motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 motion-safe:duration-500">{EXAMPLES[at]}</span>
    </span>
  );
}

const focusComposer = () => document.querySelector<HTMLTextAreaElement>('[data-ask-input]')?.focus();

/** Holds the conversation while you move between pages. It lives only in this tab, and goes when the page reloads. */
export function AskProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<Entry[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [progress, setProgress] = useState<Progress[]>([]);
  const logRef = useRef<Entry[]>([]), nextId = useRef(0), busy = useRef(false), round = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const { pathname } = useLocation();
  const onAskPage = useRef(false);
  onAskPage.current = pathname.startsWith('/ask');

  const update = useCallback((change: (l: Entry[]) => Entry[]) => { logRef.current = change(logRef.current); setLog(logRef.current); }, []);
  const add = useCallback((entry: Omit<Entry, 'id'>) => update((l) => [...l, { ...entry, id: nextId.current++ }]), [update]);
  const shown = useCallback((id: number) => update((l) => l.map((m) => (m.id === id ? { ...m, fresh: false } : m))), [update]);

  const ask = useCallback(async (question: string) => {
    if (!question || busy.current) return;
    busy.current = true;
    const mine = round.current;
    const earlier = logRef.current.filter((m) => !m.failed && !m.draft).slice(-10)
      .map((m) => ({ role: m.from === 'you' ? 'user' : 'assistant', content: m.text }));
    add({ from: 'you', text: question });
    setWaiting(true);
    setProgress([]);
    const stop = new AbortController();
    controller.current = stop;
    try {
      const r = await stream({ message: question, history: earlier, timezone: TZ }, stop.signal, (step) => {
        if (mine !== round.current) return;
        setProgress((p) => {
          const at = p.findIndex((s) => s.id === step.id);
          const next = { id: step.id, label: step.label, detail: step.detail, running: step.state === 'running' };
          return at < 0 ? [...p, next] : p.map((s, i) => (i === at ? next : s));
        });
      });
      const looked = r.steps?.length ? `, ${plural(r.steps.length, 'step')}` : '';
      if (mine === round.current) add({ from: 'aria', text: r.reply, actions: r.actions, steps: r.steps, note: r.tokensUsed ? `${number(r.tokensUsed)} tokens${looked}` : 'Answered without AI', fresh: true });
    } catch (e) {
      if (mine === round.current) {
        if (stop.signal.aborted) add({ from: 'aria', text: 'You stopped this answer.', failed: question, stopped: true });
        else add({ from: 'aria', text: message(e), failed: question });
      }
    }
    if (mine === round.current) { busy.current = false; setWaiting(false); setProgress([]); controller.current = null; }
  }, [add]);

  const stop = useCallback(() => controller.current?.abort(), []);

  const retry = useCallback((entry: Entry) => {
    if (!entry.failed || busy.current) return;
    // Take back the question and its failed answer, then ask again
    update((l) => { const at = l.findIndex((m) => m.id === entry.id); return at > 0 && l[at - 1]?.from === 'you' ? [...l.slice(0, at - 1), ...l.slice(at + 1)] : l.filter((m) => m.id !== entry.id); });
    void ask(entry.failed);
  }, [ask, update]);

  const reset = useCallback(() => {
    round.current++; // an answer still on its way is dropped
    controller.current?.abort();
    controller.current = null;
    busy.current = false;
    setWaiting(false);
    setProgress([]);
    update(() => []);
    requestAnimationFrame(focusComposer);
  }, [update]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      if (onAskPage.current) focusComposer();
      else setOpen((o) => !o);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return <AskContext value={{ open, setOpen, ask: (q) => void ask(q), retry, reset, log, waiting, progress, stop, add, shown }}>{children}</AskContext>;
}

type StreamEvent =
  | ({ type: 'step'; id: number; state: 'running' | 'done' } & AgentStep)
  | ({ type: 'done' } & ChatReply)
  | { type: 'error'; error: string };

/** Asks the agent and reports each step as it happens. The answer arrives as lines of JSON. */
async function stream(body: unknown, signal: AbortSignal, onStep: (step: Extract<StreamEvent, { type: 'step' }>) => void): Promise<ChatReply> {
  let response: Response;
  try {
    response = await fetch('/api/copilot/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new Error('Can’t reach the Aria server');
  }
  if (response.status === 401) { location.href = '/'; throw new Error('Signed out'); }
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Something went wrong (${response.status})`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    for (let end = buffer.indexOf('\n'); end >= 0; end = buffer.indexOf('\n')) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line) continue;
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === 'step') onStep(event);
      else if (event.type === 'error') throw new Error(event.error);
      else return event;
    }
  }
  throw new Error('The answer was cut off. Please try again.');
}

/** The question box at the top of Today. It opens the conversation on its own page. */
/** Ask Aria from a page: a quiet bar that opens the chat beside it */
export function AskBar({ className }: { className?: string }) {
  const { setOpen } = useAsk();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={cn('flex h-9 w-72 items-center gap-2.5 rounded-lg border border-border-strong bg-raised px-3 text-left text-foreground-3 shadow-[var(--shadow-1)] transition-colors hover:border-foreground-3 hover:text-foreground-2', className)}
    >
      <MessageSquareTextIcon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1">Ask Aria</span>
      <Kbd className="opacity-100">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</Kbd>
    </button>
  );
}

/** Ask Aria as a page of its own, like a chat app */
export function AskPage() {
  const { log, reset } = useAsk();
  if (!log.length) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-5 py-12">
        <span className="grid size-12 place-items-center rounded-2xl border bg-raised shadow-sm"><BrandMark className="size-6" /></span>
        <h1 className="mt-6 text-center text-2xl sm:text-3xl">Ask about your mail and calendar</h1>
        <p className="mt-3 max-w-130 text-center text-md text-foreground-2">Aria answers from the mail it has sorted and your next 7 days. It never sends email, and only acts when you press a button.</p>
        <div className="mt-8 w-full max-w-3xl"><Composer autoFocus /></div>
        <div className="mt-4 w-full max-w-3xl"><Suggestions /></div>
      </div>
    );
  }
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b bg-background px-5 lg:px-8">
        <h1 className="text-md font-semibold">Ask Aria</h1>
        <Button variant="ghost" onClick={reset}><SquarePenIcon />New chat</Button>
      </header>
      <div className="mx-auto w-full max-w-3xl flex-1 px-5 py-8"><Conversation /></div>
      <div className="sticky bottom-0 bg-background px-5 pb-5">
        <div className="mx-auto max-w-3xl"><Composer autoFocus /><Hint /></div>
      </div>
    </div>
  );
}

/** Beside the page when there is room, over it when there is not. Hidden on the Ask page itself. */
export function AskPanel() {
  const { open, setOpen } = useAsk();
  const { pathname } = useLocation();
  const docked = useMediaQuery('(min-width: 1280px)');
  if (pathname.startsWith('/ask')) return null;
  if (docked) {
    return open && (
      <aside aria-label="Ask Aria" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }} className="flex w-100 shrink-0 animate-in flex-col border-l duration-300 fade-in-0 slide-in-from-right-4">
        <PanelChat />
      </aside>
    );
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" data-blocking>
        <SheetTitle className="sr-only">Ask Aria</SheetTitle>
        <SheetDescription className="sr-only">Questions about your mail and calendar</SheetDescription>
        <PanelChat />
      </SheetContent>
    </Sheet>
  );
}

function PanelChat() {
  const { log, setOpen, reset } = useAsk();
  const navigate = useNavigate();
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-0.5 border-b pl-5 pr-2">
        <h2 className="mr-auto text-md">Ask Aria</h2>
        {log.length > 0 && <Tooltip label="New chat"><Button variant="ghost" size="icon-sm" aria-label="New chat" onClick={reset}><SquarePenIcon /></Button></Tooltip>}
        <Tooltip label="Open as a page"><Button variant="ghost" size="icon-sm" aria-label="Open as a page" onClick={() => { setOpen(false); navigate('/ask'); }}><Maximize2Icon /></Button></Tooltip>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setOpen(false)}><XIcon /></Button>
      </header>
      <div data-scroll className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {log.length ? <Conversation compact /> : (
          <>
            <p className="mb-4 text-foreground-2">Ask about your mail or calendar. These four are answered without AI:</p>
            <Suggestions compact />
          </>
        )}
      </div>
      <div className="p-3 pt-0"><Composer compact autoFocus /></div>
    </>
  );
}

function Suggestions({ compact }: { compact?: boolean }) {
  const { ask, waiting } = useAsk();
  return (
    <ul aria-label="Suggested questions" className={cn('grid gap-2', !compact && 'sm:grid-cols-2')}>
      {QUICK.map(([q, Icon]) => (
        <li key={q}>
          <button
            type="button"
            disabled={waiting}
            onClick={() => ask(q)}
            className="flex w-full items-center gap-3 rounded-xl border bg-background px-3.5 py-3 text-left transition-colors hover:border-border-strong hover:bg-sunken disabled:pointer-events-none disabled:opacity-50"
          >
            <Icon aria-hidden className="size-4 shrink-0 text-foreground-3" />
            <span className="flex-1 font-medium">{q}</span>
            <span className="text-xs text-foreground-3">No AI</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const Hint = () => <p className="mt-2 text-center text-xs text-foreground-3">Answers come from your sorted mail and calendar. Check anything important in Gmail</p>;

function Composer({ compact, autoFocus }: { compact?: boolean; autoFocus?: boolean }) {
  const { ask, waiting, stop } = useAsk();
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  // Grows with the text, up to about eight lines
  useLayoutEffect(() => {
    const t = box.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${Math.min(t.scrollHeight, 200)}px`;
  }, [draft]);
  useEffect(() => { if (autoFocus && matchMedia('(pointer: fine)').matches) box.current?.focus(); }, [autoFocus]);
  const send = () => { const q = draft.trim(); if (!q || waiting) return; ask(q); setDraft(''); };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); send(); }}
      className={cn('flex items-end gap-2 border border-border-strong bg-raised shadow-lg transition-colors focus-within:border-accent-text', compact ? 'rounded-2xl p-1.5 pl-3.5' : 'rounded-3xl p-2 pl-5')}
    >
      <span className="relative flex min-w-0 flex-1">
      {!compact && <Examples show={!draft} className="right-0 h-10 self-end text-md" />}
      <textarea
        ref={box}
        data-ask-input
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        maxLength={1000}
        aria-label="Question"
        placeholder={compact ? 'Ask a question' : 'Ask about your mail or calendar'}
        className={cn('min-w-0 flex-1 resize-none bg-transparent outline-none', compact ? 'py-1.5 text-base leading-6 placeholder:text-foreground-3' : 'py-2 text-md leading-6 placeholder:text-transparent')}
      />
      </span>
      {draft.length > 900 && <span className="self-center text-xs text-foreground-3">{draft.length} of 1000</span>}
      {waiting
        ? <Button type="button" variant="primary" size="icon-sm" aria-label="Stop" onClick={stop} className={cn('shrink-0 rounded-full', compact ? 'size-9' : 'size-10')}><SquareIcon className="fill-current" /></Button>
        : <Button type="submit" variant="primary" size="icon-sm" aria-label="Send" disabled={!draft.trim()} className={cn('shrink-0 rounded-full', compact ? 'size-9' : 'size-10')}><ArrowUpIcon /></Button>}
    </form>
  );
}

function Conversation({ compact }: { compact?: boolean }) {
  const { log, waiting, progress } = useAsk();
  const list = useRef<HTMLOListElement>(null);
  // Keep the newest message in view while it is written out
  useEffect(() => {
    const ol = list.current, scroller = ol?.closest<HTMLElement>('[data-scroll]');
    if (!ol || !scroller) return;
    const toEnd = () => { scroller.scrollTop = scroller.scrollHeight; };
    toEnd();
    const seen = new ResizeObserver(toEnd);
    seen.observe(ol);
    return () => seen.disconnect();
  }, []);
  const last = [...log].reverse().find((m) => m.from === 'aria');
  return (
    <>
      <ol ref={list} aria-label="Conversation" className={cn('grid', compact ? 'gap-6' : 'gap-8')}>
        {log.map((m) => <Message key={m.id} entry={m} compact={compact} />)}
        {waiting && (
          <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
            <Avatar />
            <div className="min-w-0 pt-1">
              {progress.length > 0 && (
                <ol aria-label="What Aria is doing" className="mb-2 grid gap-1.5 text-sm text-foreground-2">
                  {progress.map((s) => <StepRow key={s.id} step={s} running={s.running} />)}
                </ol>
              )}
              <span aria-hidden className="flex h-5 items-center gap-1">
                {[0, 1, 2].map((i) => <i key={i} className="size-1.5 animate-[typing_1.2s_ease-in-out_infinite] rounded-full bg-foreground-3" style={{ animationDelay: `${i * 150}ms` }} />)}
              </span>
            </div>
          </li>
        )}
      </ol>
      {/* Screen readers hear the whole answer once, not each word as it is written */}
      <p role="status" className="sr-only">{waiting ? (progress.at(-1)?.label ?? 'Aria is reading your mail') : last && !last.fresh ? last.text : ''}</p>
    </>
  );
}

const Avatar = () => <span aria-hidden className="grid size-7 place-items-center rounded-full border bg-raised"><BrandMark className="size-3.5" /></span>;

function Message({ entry, compact }: { entry: Entry; compact?: boolean }) {
  const { retry, waiting, shown } = useAsk();
  const text = useWrite(entry.text, !!entry.fresh, () => shown(entry.id));
  const done = text.length === entry.text.length;
  if (entry.from === 'you') {
    return <li className={cn('ml-auto max-w-[85%] whitespace-pre-wrap rounded-3xl bg-muted px-4 py-2.5 wrap-anywhere', !compact && 'text-md')}>{entry.text}</li>;
  }
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
      <Avatar />
      <div className="min-w-0 pt-0.5 wrap-anywhere">
        <h3 className="sr-only">Aria</h3>
        {entry.failed ? (
          <>
            <p className={entry.stopped ? 'text-foreground-2' : 'text-danger'}>{entry.text}</p>
            <Button className="mt-3" disabled={waiting} onClick={() => retry(entry)}><RotateCwIcon />{entry.stopped ? 'Ask again' : 'Try again'}</Button>
          </>
        ) : (
          <>
            {entry.steps && entry.steps.length > 0 && <Steps steps={entry.steps} />}
            {entry.draft ? <Draft draft={entry.draft} /> : <Rich text={text} className={compact ? 'text-base' : 'text-md'} />}
            {done && (
              <div className="animate-in fade-in-0 duration-300">
                {entry.actions && entry.actions.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{entry.actions.map((a, i) => <ActionButton key={i} action={a} />)}</div>}
                <div className="mt-1.5 flex items-center gap-1 text-xs text-foreground-3">
                  {!entry.draft && <CopyButton text={entry.text} />}
                  {entry.note}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}

const StepRow = ({ step, running }: { step: AgentStep; running?: boolean }) => (
  <li className="flex items-start gap-2">
    {running
      ? <LoaderCircleIcon aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-foreground-3" />
      : <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-foreground-3" />}
    <span className="min-w-0">{step.label}{step.detail && <span className="text-foreground-3">, {step.detail.toLowerCase()}</span>}</span>
  </li>
);

/** What Aria looked up, folded away under the answer's first line */
function Steps({ steps }: { steps: AgentStep[] }) {
  return (
    <details className="group mb-3 text-sm text-foreground-2">
      <summary className="inline-flex list-none items-center gap-1 rounded-sm text-foreground-3 transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon aria-hidden className="size-4 transition-transform group-open:rotate-90" />
        Looked at {plural(steps.length, 'thing')}
      </summary>
      <ol className="mt-2 grid gap-1.5 border-l pl-4">
        {steps.map((s, i) => <StepRow key={i} step={s} />)}
      </ol>
    </details>
  );
}

/** Writes a new answer out over well under a second, word by word. Instant when the device asks for less motion. */
function useWrite(text: string, fresh: boolean, onDone: () => void) {
  const [length, setLength] = useState(() => (fresh && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : text.length));
  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    if (length >= text.length) { if (fresh) finish.current(); return; }
    const frame = requestAnimationFrame(() => setLength((at) => {
      const space = text.indexOf(' ', at + Math.max(3, Math.ceil(text.length / 40)));
      return space < 0 ? text.length : space;
    }));
    return () => cancelAnimationFrame(frame);
  }, [length, text, fresh]);
  return text.slice(0, length);
}

const BULLET = /^\s*([•*-]|\d+[.)])\s+/;
const inline = (line: string) => line.split(/(\*\*[^*]+\*\*)/).map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part));

/** Paragraphs, bullet and numbered lists, and **bold**, the formatting answers use */
function Rich({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  for (const block of text.split(/\n{2,}/)) {
    let para: string[] = [];
    let list: { ordered: boolean; items: string[] } | null = null;
    const endPara = () => {
      if (para.length) blocks.push(<p key={blocks.length}>{para.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>)}</p>);
      para = [];
    };
    const endList = () => {
      if (!list) return;
      const items = list.items.map((t, i) => <li key={i} className="pl-1">{inline(t)}</li>);
      blocks.push(list.ordered
        ? <ol key={blocks.length} className="-mt-1.5 grid list-decimal gap-1 pl-5 marker:text-foreground-3">{items}</ol>
        : <ul key={blocks.length} className="-mt-1.5 grid list-disc gap-1 pl-5 marker:text-foreground-3">{items}</ul>);
      list = null;
    };
    for (const line of block.split('\n')) {
      if (!line.trim()) continue;
      const bullet = line.match(BULLET);
      if (bullet) {
        // A short line right above a list is its title, like "Needs a reply (3)"
        const title = para.length > 0 ? para[para.length - 1]! : '';
        if (!list && title.length <= 60 && !/[.?!:]$/.test(title)) {
          para.pop();
          endPara();
          if (title) blocks.push(<p key={blocks.length} className="font-semibold">{inline(title)}</p>);
        }
        endPara();
        const ordered = /\d/.test(bullet[1] ?? '');
        if (!list || list.ordered !== ordered) { endList(); list = { ordered, items: [] }; }
        list.items.push(line.slice(bullet[0].length));
      } else {
        endList();
        para.push(line);
      }
    }
    endPara();
    endList();
  }
  return <div className={cn('grid gap-3 leading-relaxed', className)}>{blocks}</div>;
}

/** A drafted reply, set like an email so it is clear what would be pasted */
function Draft({ draft }: { draft: { subject: string; body: string } }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1500); return () => clearTimeout(t); }, [copied]);
  return (
    <figure className="overflow-hidden rounded-xl border bg-raised">
      <figcaption className="flex items-center gap-3 border-b bg-sunken py-2 pl-4 pr-2">
        <span className="min-w-0 flex-1 truncate text-sm"><span className="text-foreground-3">Subject </span>{draft.subject}</span>
        <Button size="sm" onClick={() => void navigator.clipboard.writeText(draft.body).then(() => setCopied(true), () => toast.error('Your browser blocked copying'))}>
          {copied ? <CheckIcon /> : <CopyIcon />}{copied ? 'Copied' : 'Copy draft'}
        </Button>
      </figcaption>
      <p className="whitespace-pre-wrap p-4 leading-relaxed">{draft.body}</p>
    </figure>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1500); return () => clearTimeout(t); }, [copied]);
  return (
    <Tooltip label={copied ? 'Copied' : 'Copy answer'}>
      <Button variant="ghost" size="icon-sm" aria-label="Copy answer" className="-ml-2 text-foreground-3" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => toast.error('Your browser blocked copying'))}>
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </Tooltip>
  );
}

/** Suggestions from the AI only run when their button is pressed */
function ActionButton({ action: a }: { action: ChatAction }) {
  const { add } = useAsk();
  const book = useBooking();
  const client = useQueryClient();
  const [used, setUsed] = useState(false);
  const run = async () => {
    if (a.type === 'schedule') return book(a);
    if (a.type === 'draft-reply') return add({ from: 'aria', text: `Subject: ${a.subject}\n\n${a.body}`, draft: { subject: a.subject, body: a.body }, note: 'Aria does not send email. Paste this into your reply in Gmail' });
    setUsed(true);
    try {
      await Promise.all(a.ids.map((id) => (a.type === 'archive'
        ? api(`/api/emails/${id}/status`, { method: 'PATCH', body: { status: 'archived' } })
        : api(`/api/emails/${id}/urgent`, { method: 'POST' }))));
      toast(a.type === 'archive' ? `Archived ${plural(a.ids.length, 'email')} in Aria` : `Marked ${plural(a.ids.length, 'email')} urgent`);
      void refreshAll(client);
    } catch (e) { setUsed(false); toast.error(message(e)); }
  };
  return <Button disabled={used} onClick={() => void run()}>{a.label}</Button>;
}
