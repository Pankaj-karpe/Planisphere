import type { ReactNode } from 'react';
import { Card } from '@/design-system/primitives/Card';
import { cn } from '@/utils/cn';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <Card className={cn('mx-auto flex max-w-md flex-col items-center gap-3 py-10 text-center', className)}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
      {action}
    </Card>
  );
}