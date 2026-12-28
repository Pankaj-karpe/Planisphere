import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

/** Frosted overlay for putting controls on top of 3D scenes. */
export function GlassPanel({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl border border-line/60 bg-surface/60 p-4 backdrop-blur-md', className)}
      {...rest}
    />
  );
}