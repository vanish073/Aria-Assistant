import type { ComponentProps } from 'react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

/** A panel from the side. Without `overlay` the page behind stays usable. */
export function SheetContent({ className, side, overlay = true, ...props }: ComponentProps<typeof SheetPrimitive.Content> & { side: 'left' | 'right'; overlay?: boolean }) {
  return (
    <SheetPrimitive.Portal>
      {overlay && <SheetPrimitive.Overlay className="fixed inset-0 z-40 bg-scrim duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />}
      <SheetPrimitive.Content
        className={cn(
          'fixed inset-y-0 z-40 flex flex-col bg-background shadow-lg duration-300 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0',
          side === 'left'
            ? 'left-0 w-64 border-r data-[state=closed]:slide-out-to-left-8 data-[state=open]:slide-in-from-left-8'
            : 'right-0 w-full border-l data-[state=closed]:slide-out-to-right-8 data-[state=open]:slide-in-from-right-8 sm:w-100',
          className,
        )}
        {...props}
      />
    </SheetPrimitive.Portal>
  );
}
