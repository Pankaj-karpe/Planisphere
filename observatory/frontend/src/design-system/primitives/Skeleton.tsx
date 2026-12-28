import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

/** Grey placeholder shown while data loads. */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-surface-2', className)} {...rest} />;
}