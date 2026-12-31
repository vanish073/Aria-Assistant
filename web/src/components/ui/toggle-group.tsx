import { slideLayer, useSlide } from '@/lib/hooks';
import { ToggleGroup as TogglePrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

type Props<T extends string> = { value: T; onValueChange: (value: T) => void; options: readonly (readonly [T, string])[]; tone?: 'neutral' | 'accent'; className?: string; 'aria-label': string };

/** One choice out of a few. `accent` is for choices Aria acts on. */
export function Segmented<T extends string>({ value, onValueChange, options, tone = 'neutral', className, 'aria-label': label }: Props<T>) {
  const { box, thumb } = useSlide<HTMLDivElement>(value);
  return (
    <TogglePrimitive.Root
      ref={box}
      type="single"
      value={value}
      onValueChange={(v) => v && onValueChange(v as T)} // a choice cannot be switched off
      className={cn('relative flex gap-0.5 rounded-md bg-muted p-0.5', className)}
      aria-label={label}
    >
      {/* The chosen option's background slides from the last choice */}
      <span ref={thumb} aria-hidden className={cn(slideLayer, 'rounded-sm', tone === 'accent' ? 'bg-accent' : 'bg-raised shadow-sm dark:bg-border-strong')} />
      {options.map(([v, label]) => (
        <TogglePrimitive.Item
          key={v}
          value={v}
          data-thumb-on={v === value ? '' : undefined}
          className={cn(
            'relative h-7 flex-1 whitespace-nowrap rounded-sm px-2.5 text-sm font-medium text-foreground-2 transition-colors duration-300 hover:text-foreground pointer-coarse:h-9',
            tone === 'accent' ? 'data-[state=on]:bg-accent data-[state=on]:text-on-accent' : 'data-[state=on]:bg-raised data-[state=on]:text-foreground data-[state=on]:shadow-sm dark:data-[state=on]:bg-border-strong',
          )}
        >
          {label}
        </TogglePrimitive.Item>
      ))}
    </TogglePrimitive.Root>
  );
}
