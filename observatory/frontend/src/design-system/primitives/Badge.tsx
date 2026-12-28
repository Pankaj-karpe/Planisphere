import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone = 'neutral' | 'accent' | 'warning' | 'success';

const TONES: Record<BadgeTone, string> = {
  neutral: 'border-line text-muted',
  accent: 'border-accent/40 text-accent',
  warning: 'border-warning/50 text-warning',
  success: 'border-success/50 text-success',
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        TONES[tone],
        className,
      )}
      {...rest}
    />
  );
}