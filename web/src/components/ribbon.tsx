import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { hour, time } from '@/lib/format';
import { cn } from '@/lib/utils';

const HOUR = 36e5;

/** One email in a sitting. Without href it is drawn but not a link, as in the landing page's sample day. */
export type Part = { id: string; title: string; start: string | number; end: string | number; href?: string };
export type Block = {
  id: string;
  start: string | number;
  end: string | number;
  title: string;
  note: string;
  /** Email placed by Aria. Without it the block is a meeting. */
  mail?: boolean;
  parts?: Part[];
};
export type Range = { from: number; to: number };

const ms = (t: string | number) => +new Date(t);

/** Whole hours on the local clock. Uses setMinutes because some timezones are half an hour off UTC. */
export function hourRange(times: (string | number)[]): Range {
  const last = new Date(Math.max(...times.map(ms)));
  return {
    from: new Date(Math.min(...times.map(ms))).setMinutes(0, 0, 0),
    to: last.setMinutes(last.getMinutes() || last.getSeconds() ? 60 : 0, 0, 0),
  };
}

/** Blocks that overlap share the height instead of covering each other */
function lanes(blocks: Block[]) {
  const placed: { block: Block; lane: number; of: number }[] = [];
  let group: typeof placed = [], ends: number[] = [];
  const close = () => { group.forEach((p) => { p.of = ends.length; }); group = []; ends = []; };
  for (const block of [...blocks].sort((a, b) => ms(a.start) - ms(b.start))) {
    if (ends.length && ends.every((e) => e <= ms(block.start))) close();
    let lane = ends.findIndex((e) => e <= ms(block.start));
    if (lane < 0) lane = ends.length;
    ends[lane] = ms(block.end);
    const entry = { block, lane, of: 1 };
    group.push(entry);
    placed.push(entry);
  }
  close();
  return placed;
}

const percent = (t: string | number, { from, to }: Range) => Math.min(100, Math.max(0, ((ms(t) - from) / (to - from)) * 100));
const hoursIn = ({ from, to }: Range) => Array.from({ length: Math.round((to - from) / HOUR) }, (_, i) => from + i * HOUR);

export function Hours({ range, className }: { range: Range; className?: string }) {
  return (
    <div aria-hidden className={cn('@container relative h-6 text-xs text-foreground-3', className)}>
      {hoursIn(range).map((t, i) => (
        <span key={t} className={cn('absolute top-0 whitespace-nowrap pl-1.5', i % 2 === 1 && '@max-[640px]:hidden')} style={{ left: `${percent(t, range)}%` }}>{hour(t)}</span>
      ))}
    </div>
  );
}

type RibbonProps = {
  range: Range;
  blocks: Block[];
  /** The current time. Passing it, even outside the range, keeps room for its label so the ribbon never jumps. */
  now?: number | null;
  /** The task being pointed at, here or in a list beside the ribbon */
  active?: string | null;
  onActive?: (id: string | null) => void;
  /** Wraps a meeting, for example in a popover trigger */
  wrap?: (block: Block, node: ReactNode) => ReactNode;
  className?: string;
  animate?: boolean;
  /** Write the hours along the top, with the current time among them */
  axis?: boolean;
};

// The ribbon is a ruled line, like a day planner: a stroke for each meeting in ink and each email in cobalt,
// its name written above the stroke and its time below
const CHIP = 22, TITLE = 18, LANE = 10, STROKE = 6, NOTE = 16;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(960); // a laptop-sized guess until measured, so the prerendered page has its labels
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A day drawn to scale: ink for meetings, cobalt for email Aria has placed */
export function Ribbon({ range, blocks, now, active, onActive, wrap, className, animate, axis }: RibbonProps) {
  const [ref, px] = useWidth<HTMLDivElement>();
  const placed = lanes(blocks);
  const depth = Math.max(1, ...placed.map((p) => p.of));
  const stroke = (now != null || axis ? CHIP : 0) + TITLE + 6;
  const noteTop = stroke + (depth - 1) * LANE + STROKE + 6;
  const height = noteTop + NOTE;
  // On entrance the meetings are drawn first, then each email is written into its gap
  const mailOrder = new Map(placed.filter((p) => p.block.mail).map((p, k) => [p.block.id, k]));
  const showNow = now != null && now > range.from && now < range.to;
  return (
    <div ref={ref} className={cn('relative', className)} style={{ height }}>
      <i aria-hidden className="absolute inset-x-0 h-px bg-border-strong" style={{ top: stroke + STROKE / 2 - 0.5 }} />
      {hoursIn(range).map((t) => <i key={t} aria-hidden className="absolute h-2.5 w-px bg-border-strong" style={{ left: `${percent(t, range)}%`, top: stroke - 2 }} />)}
      {axis && hoursIn(range).map((t, i) => (
        <span key={t} aria-hidden className={cn('absolute top-0 whitespace-nowrap text-xs leading-[18px] text-foreground-3', i > 0 && '-translate-x-1/2', ((i % 2 === 1 && px < 640) || (showNow && Math.abs(percent(t, range) - percent(now, range)) * px < 6400)) && 'hidden')} style={{ left: `${percent(t, range)}%` }}>{hour(t)}</span>
      ))}
      {showNow && <i aria-hidden className="absolute bottom-0 top-0 w-px bg-foreground" style={{ left: `${percent(now, range)}%` }} />}
      {placed.map(({ block, lane }, i) => {
        const left = percent(block.start, range), width = percent(block.end, range) - left;
        // The name may run on past its stroke, up to where the next thing starts
        const next = Math.min(100, ...placed.filter((o) => o.block !== block && ms(o.block.start) >= ms(block.start) && (lane === 0) === (o.lane === 0)).map((o) => percent(o.block.start, range)));
        const room = Math.max(width, next - left - 0.8);
        const roomPx = (room / 100) * px;
        const showTitle = roomPx >= 64, showNote = roomPx >= 52;
        const activePart = block.parts?.find((p) => p.id === active);
        const title = activePart?.title ?? block.title;
        const delay = animate ? (block.mail ? 650 + (mailOrder.get(block.id) ?? 0) * 220 : i * 60) : 0;
        const draw = animate ? 'motion-safe:animate-[draw_700ms_var(--ease-out)_backwards]' : undefined;
        const ink = block.mail ? 'bg-accent-text' : 'bg-meeting-dot';
        const words = (
          <>
            {showTitle && (lane === 0
              ? <b className={cn('pointer-events-none absolute inset-x-0 truncate text-sm font-medium', block.mail && 'text-accent-text')} style={{ top: stroke - TITLE - 6 }}><span className="bg-background pr-1">{title}</span></b>
              : null)}
            {showNote && (
              <small className="pointer-events-none absolute inset-x-0 truncate text-xs text-foreground-3 tabular-nums" style={{ top: noteTop }}>
                <span className="bg-background pr-1">{lane === 0 ? block.note : block.title}</span>
              </small>
            )}
          </>
        );
        const strokeStyle: CSSProperties = { top: stroke + lane * LANE, height: STROKE, width: `${(width / room) * 100}%`, animationDelay: `${delay}ms` };
        const box: CSSProperties = { left: `${left}%`, width: `${room}%`, top: 0, height };
        if (block.mail) {
          const span = { from: ms(block.start), to: ms(block.end) };
          return (
            <div key={block.id} className="absolute" style={box}>
              {words}
              <div className={cn('absolute left-0 origin-left', draw)} style={strokeStyle}>
                {block.parts?.map((p) => {
                  const start = percent(p.start, span);
                  return (
                    <i key={p.id} aria-hidden className={cn('absolute inset-y-0 rounded-full transition-transform duration-200', ink, p.id === active && 'scale-y-[1.67]')} style={{ left: `${start}%`, width: `calc(${percent(p.end, span) - start}% - 2px)` }} />
                  );
                })}
                {!block.parts?.length && <i aria-hidden className={cn('absolute inset-0 rounded-full', ink)} />}
              </div>
              {/* Each email is a link the height of the ribbon, over its own stretch of the stroke */}
              {block.parts?.filter((p) => p.href).map((p) => {
                const start = (percent(p.start, span) * width) / room;
                return (
                  <a
                    key={p.id}
                    href={p.href}
                    aria-label={`${p.title}, ${time(p.start)}`}
                    title={`${p.title}, ${time(p.start)}`}
                    onPointerEnter={() => onActive?.(p.id)}
                    onPointerLeave={() => onActive?.(null)}
                    onFocus={() => onActive?.(p.id)}
                    onBlur={() => onActive?.(null)}
                    className="absolute inset-y-0 rounded-sm focus-visible:outline-offset-0"
                    style={{ left: `${start}%`, width: `${((percent(p.end, span) - percent(p.start, span)) * width) / room}%` }}
                  />
                );
              })}
            </div>
          );
        }
        const content = (
          <>
            {words}
            <i aria-hidden className={cn('absolute left-0 origin-left rounded-full transition-colors group-hover:bg-foreground group-data-[state=open]:bg-foreground', ink, draw)} style={strokeStyle} />
          </>
        );
        return wrap
          ? wrap(block, <button key={block.id} type="button" title={`${block.title}, ${block.note}`} aria-label={showTitle && lane === 0 ? undefined : `${block.title}, ${block.note}`} className="group absolute rounded-sm text-left" style={box}>{content}</button>)
          : <div key={block.id} title={`${block.title}, ${block.note}`} className="group absolute" style={box}>{content}</div>;
      })}
      {showNow && (
        <span aria-hidden className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-sm bg-foreground px-1.5 text-xs font-medium leading-[18px] text-background tabular-nums" style={{ left: `${percent(now, range)}%` }}>{time(now)}</span>
      )}
    </div>
  );
}

/** Tasks that follow each other without a break are one sitting */
export function sittings<T extends { start: string; end: string }>(tasks: T[]) {
  const out: { start: string; end: string; tasks: T[] }[] = [];
  for (const t of tasks) {
    const last = out.at(-1);
    if (last && ms(t.start) - ms(last.end) < 6e4) { last.end = t.end; last.tasks.push(t); }
    else out.push({ start: t.start, end: t.end, tasks: [t] });
  }
  return out;
}
