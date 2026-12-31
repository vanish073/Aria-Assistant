import { Slider as SliderPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

type Props = { value: number; onValueChange: (value: number) => void; min: number; max: number; step: number; className?: string; 'aria-label': string; valueText: string };

export function Slider({ value, onValueChange, className, 'aria-label': label, valueText, ...props }: Props) {
  return (
    <SliderPrimitive.Root value={[value]} onValueChange={([v]) => v !== undefined && onValueChange(v)} className={cn('relative flex h-11 w-full touch-none select-none items-center', className)} {...props}>
      <SliderPrimitive.Track className="relative h-2 grow overflow-hidden rounded-full bg-muted">
        <SliderPrimitive.Range className="absolute h-full bg-foreground" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={label} aria-valuetext={valueText} className="block size-7 cursor-grab rounded-full border-2 border-foreground bg-background transition-[scale] active:scale-105 active:cursor-grabbing" />
    </SliderPrimitive.Root>
  );
}
