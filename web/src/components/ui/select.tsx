import type { ComponentProps } from 'react';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

type Props = Omit<ComponentProps<typeof SelectPrimitive.Root>, 'children'> & {
  options: readonly (readonly [value: string, label: string])[];
  className?: string;
  id?: string;
  'aria-label'?: string;
};

export function Select({ options, className, id, 'aria-label': ariaLabel, ...props }: Props) {
  return (
    <SelectPrimitive.Root {...props}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn('flex h-8 items-center justify-between gap-2 rounded-md border border-border-strong bg-background px-2.5 text-sm transition-colors hover:bg-muted disabled:opacity-45 pointer-coarse:h-10', className)}
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon><ChevronDownIcon className="size-4 text-foreground-3" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 min-w-(--radix-select-trigger-width) rounded-md border bg-raised shadow-lg duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map(([value, label]) => (
              <SelectPrimitive.Item key={value} value={value} className="flex h-8 select-none items-center justify-between gap-4 rounded-sm px-2 text-sm outline-none data-[highlighted]:bg-muted pointer-coarse:h-10">
                <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator><CheckIcon className="size-4" /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
