import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Input = ({ className, ...props }: ComponentProps<'input'>) => (
  <input
    className={cn(
      'h-9 w-full min-w-0 rounded-md border border-border-strong bg-background px-3 transition-colors placeholder:text-foreground-3 hover:border-foreground-3 focus-visible:border-foreground focus-visible:outline-offset-0 disabled:opacity-45 aria-invalid:border-danger pointer-coarse:h-11 pointer-coarse:text-md',
      className,
    )}
    {...props}
  />
);

export const Field = ({ label, hint, className, children, ...props }: ComponentProps<'label'> & { label: string; hint?: string }) => (
  <label className={cn('grid gap-1.5 text-sm', className)} {...props}>
    <span className="flex justify-between text-foreground-2">{label}{hint && <span className="text-danger">{hint}</span>}</span>
    {children}
  </label>
);
