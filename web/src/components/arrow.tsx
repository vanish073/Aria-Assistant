import { cn } from '@/lib/utils';

/**
 * A chevron that gains a short line on hover, so it reads as an arrow moving forward.
 * Put `group` on the link or button that holds it.
 */
export const HoverArrow = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 10 10" className={cn('size-2.5 shrink-0 overflow-visible', className)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M0 5h7" className="opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" />
    <path d="M1 1l4 4-4 4" className="transition-transform duration-200 ease-out group-hover:translate-x-[3px] group-focus-visible:translate-x-[3px]" />
  </svg>
);
