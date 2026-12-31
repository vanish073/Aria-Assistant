import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

export function useMediaQuery(query: string) {
  return useSyncExternalStore((f) => {
    const m = matchMedia(query);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, () => matchMedia(query).matches);
}

/** The current time, moving once a minute */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Single-key shortcuts. Quiet while typing, in a dialog or menu, or with a modifier held. */
export function useShortcuts(keys: Record<string, () => void>) {
  const latest = useRef(keys);
  useEffect(() => { latest.current = keys; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox], [role=combobox]')) return;
      if (document.querySelector('[role=dialog][data-state=open][aria-modal=true], [data-blocking][data-state=open]')) return;
      const run = latest.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (run) { e.preventDefault(); run(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const useIsoLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Makes a selection slide to its new place instead of jumping. The chosen item keeps its own
 * background; while it moves, a layer travels from the old item to the new one and then hides.
 * Put `box` on the positioned container and <span ref={thumb} /> styled like the selection inside it.
 */
export function useSlide<T extends HTMLElement>(key: unknown, selector = '[data-thumb-on]') {
  const box = useRef<T>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const last = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useIsoLayoutEffect(() => {
    const el = box.current, layer = thumb.current;
    const on = el?.querySelector<HTMLElement>(selector);
    const now = on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight } : null;
    const before = last.current;
    last.current = now;
    // Nothing to slide when either place is hidden, such as a closed menu
    if (!el || !layer || !before || !now || !before.w || !now.w || !now.h || reduced() || (before.x === now.x && before.y === now.y)) return;
    Object.assign(layer.style, { width: `${now.w}px`, height: `${now.h}px` });
    el.dataset.sliding = '';
    const move = layer.animate(
      [
        { opacity: 1, transform: `translate(${before.x}px, ${before.y}px) scale(${before.w / now.w}, ${before.h / now.h})` },
        { opacity: 1, transform: `translate(${now.x}px, ${now.y}px)` },
      ],
      { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    const done = () => { delete el.dataset.sliding; };
    move.onfinish = done;
    move.oncancel = done;
    return () => move.cancel();
  }, [key, selector]);
  return { box, thumb };
}

/** The class for the sliding layer: hidden until it moves */
export const slideLayer = 'pointer-events-none absolute left-0 top-0 origin-top-left opacity-0';

/** A number that counts to its new value instead of jumping */
export function useTween(value: number, duration = 450) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced()) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current;
    let frame = requestAnimationFrame(function tick(t) {
      const k = Math.min(1, (t - start) / duration), eased = 1 - (1 - k) ** 3;
      const v = Math.round(a + (value - a) * eased);
      setShown(v);
      from.current = v;
      if (k < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return shown;
}

/** Steps through a list every few seconds while `on`. Stays put when the device asks for less motion. */
export function useCycle(length: number, on: boolean, every = 3500) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!on || length < 2 || reduced()) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % length), every);
    return () => clearInterval(timer);
  }, [on, length, every]);
  return index;
}
