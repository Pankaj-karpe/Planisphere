import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div 
      className={cn('rounded-2xl border border-line bg-surface/70 p-5 backdrop-blur-sm', className)} 
      {...rest}
    />
  );
}