import { Spinner } from '@/design-system/primitives/Spinner';
import type { TraceItem } from '@/features/ask-the-sky/types';
import { cn } from '@/utils/cn';

export function traceDetail(item: TraceItem): string {
  const parts: string[] = [];
  if (item.durationMs !== null) parts.push(`${Math.round(item.durationMs)} ms`);
  if (item.cached) parts.push('cached');
  if (item.source) parts.push(item.source);
  return parts.join(' · ');
}

export function ToolTraceChip({ item }: { item: TraceItem }) {
  const label =
    item.status === 'running' ? 'In progress' : item.status === 'ok' ? 'Completed' : 'Failed';
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs text-[#F3F5F8]',
        item.status === 'error' ? 'border-warning/50 bg-warning/10' : 'border-accent/30 bg-accent/10',
      )}
    >
      <span className="mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center" role="img" aria-label={label}>
        {item.status === 'running' ? (
          <Spinner label="Running tool" className="h-3.5 w-3.5" />
        ) : item.status === 'ok' ? (
          <span aria-hidden className="text-success">✓</span>
        ) : (
          <span aria-hidden className="text-warning">!</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block break-words">{item.summary || item.name}</span>
        <span className="block break-words tabular-nums text-[11px] text-muted">{traceDetail(item)}</span>
      </span>
    </div>
  );
}