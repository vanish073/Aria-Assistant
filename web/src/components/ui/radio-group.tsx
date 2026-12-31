import type { ComponentProps } from 'react';
import { RadioGroup as RadioPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export const RadioGroup = RadioPrimitive.Root;

export const RadioDot = ({ className, ...props }: ComponentProps<typeof RadioPrimitive.Item>) => (
  <RadioPrimitive.Item
    className={cn('grid size-4 shrink-0 place-items-center rounded-full border border-border-strong bg-background transition-colors hover:border-foreground-3 data-[state=checked]:border-foreground', className)}
    {...props}
  >
    <RadioPrimitive.Indicator className="size-2 rounded-full bg-foreground" />
  </RadioPrimitive.Item>
);

/** The whole tile is the radio button */
export const RadioTile = ({ className, ...props }: ComponentProps<typeof RadioPrimitive.Item>) => (
  <RadioPrimitive.Item
    className={cn('rounded-md border border-border-strong px-3 py-2 text-left transition-colors hover:bg-muted data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-on-accent', className)}
    {...props}
  />
);
