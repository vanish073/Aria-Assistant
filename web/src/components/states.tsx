import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { message } from '@/lib/api';
import { cn } from '@/lib/utils';

export function Empty({ icon: Icon, title, children, action, className }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-start gap-1 py-6', className)}>
      {Icon && <Icon aria-hidden className="mb-2 size-5 text-foreground-3" />}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-prose text-sm text-foreground-2">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export const Failed = ({ error, retry, className }: { error: unknown; retry: () => void; className?: string }) => (
  <div role="alert" className={cn('flex flex-col items-start gap-1 py-6', className)}>
    <p className="font-medium">This didn’t load</p>
    <p className="text-sm text-foreground-2">{message(error)}</p>
    <Button className="mt-3" onClick={retry}>Try again</Button>
  </div>
);

export function PageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-2xl">{title}</h1>
        {children && <p className="mt-0.5 text-foreground-2">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export const Page = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('mx-auto w-full max-w-300 px-4 pb-16 pt-5 md:px-8 md:pt-8', className)}>{children}</div>
);

export const Kbd = ({ children, className }: { children: ReactNode; className?: string }) => (
  <kbd className={cn('rounded-xs border border-current/25 px-1 font-sans text-xs leading-4 opacity-80', className)}>{children}</kbd>
);
