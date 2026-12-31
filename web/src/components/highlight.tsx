import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The line that matters, marked the way you would with a highlighter */
export const Highlight = ({ children, className }: { children: ReactNode; className?: string }) => (
  <mark className={cn('rounded-xs bg-mark box-decoration-clone px-1 py-0.5 text-on-mark', className)}>{children}</mark>
);
