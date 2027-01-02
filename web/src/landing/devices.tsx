import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A laptop drawn in code: aluminium bezel, screen, and the hinge and base under it */
export function Laptop({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto w-full max-w-[1120px]', className)}>
      <div className="lid rounded-[22px] bg-[#1d1d1f] p-[10px] shadow-[inset_0_0_0_1px_#ffffff1f,0_40px_80px_-32px_#00000059] md:rounded-[28px] md:p-[14px]">
        <div className="relative overflow-hidden rounded-[13px] bg-background md:rounded-[16px]">
          {children}
          {/* the camera notch */}
          <i aria-hidden className="absolute left-1/2 top-0 h-[14px] w-[120px] -translate-x-1/2 rounded-b-[8px] bg-[#1d1d1f]" />
        </div>
      </div>
      <div aria-hidden className="relative mx-[-3%] h-[14px] rounded-b-[14px] bg-linear-to-b from-[#d4d4d8] to-[#a1a1aa] shadow-[0_24px_40px_-20px_#00000066] md:h-[18px] dark:from-[#4a4a4e] dark:to-[#2a2a2d]">
        <i className="absolute left-1/2 top-0 h-[6px] w-[16%] -translate-x-1/2 rounded-b-[8px] bg-[#00000026]" />
      </div>
    </div>
  );
}

/** A phone drawn in code, with its own screen */
export function Phone({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative mx-auto w-[300px] rounded-[52px] bg-[#1d1d1f] p-[11px] shadow-[inset_0_0_0_1px_#ffffff26,inset_0_0_0_3px_#3a3a3d,0_40px_80px_-30px_#00000066]', className)}>
      <div className="relative h-[560px] overflow-hidden rounded-[42px] bg-background">
        <i aria-hidden className="absolute left-1/2 top-[11px] z-10 h-[26px] w-[88px] -translate-x-1/2 rounded-full bg-[#000]" />
        <div className="h-full overflow-hidden pt-12">{children}</div>
      </div>
    </div>
  );
}
