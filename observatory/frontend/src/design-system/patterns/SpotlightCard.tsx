import type { HTMLAttributes, PointerEvent } from 'react';
import { cn } from '@/utils/cn';

/** A card with a soft highlight that follows the cursor. */
export function SpotlightCard({ className, onPointerMove, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
    onPointerMove?.(e);
  };
  return (
    <div
      className={cn('spotlight rounded-2xl border border-line bg-surface/70 p-4 backdrop-blur-sm', className)}
      onPointerMove={move}
      {...rest}
    />
  );
}