import { cn } from '@/lib/utils';

/** Two meetings with an email placed between them */
export const BrandMark = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 20 20" className={cn('size-5', className)}>
    <rect x="0" y="3" width="5" height="14" rx="1.5" className="fill-foreground" />
    <rect x="7.5" y="3" width="5" height="14" rx="1.5" className="fill-accent" />
    <rect x="15" y="3" width="5" height="14" rx="1.5" className="fill-foreground" />
  </svg>
);

export const Brand = ({ className }: { className?: string }) => (
  <span className={cn('flex items-center gap-2 text-md font-semibold tracking-[-0.01em]', className)}>
    <BrandMark />
    Aria
  </span>
);
