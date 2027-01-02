import type { ComponentProps } from 'react';
import { CheckIcon } from 'lucide-react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

const item = 'flex h-8 select-none items-center gap-2 rounded-sm px-2 text-sm outline-none data-[highlighted]:bg-muted pointer-coarse:h-10 [&_svg]:size-4 [&_svg]:text-foreground-3';

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn('z-50 min-w-48 rounded-md border bg-raised p-1 shadow-lg duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0', className)}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}
export const DropdownMenuItem = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.Item>) => <MenuPrimitive.Item className={cn(item, className)} {...props} />;
export const DropdownMenuLabel = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.Label>) => <MenuPrimitive.Label className={cn('truncate px-2 py-1.5 text-xs text-foreground-3', className)} {...props} />;
export const DropdownMenuSeparator = () => <MenuPrimitive.Separator className="-mx-1 my-1 h-px bg-border" />;
export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem className={cn(item, className)} {...props}>
      {children}
      <MenuPrimitive.ItemIndicator className="ml-auto"><CheckIcon /></MenuPrimitive.ItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}
