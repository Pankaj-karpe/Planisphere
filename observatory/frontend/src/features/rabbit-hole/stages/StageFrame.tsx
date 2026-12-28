import type { ReactNode } from 'react';
import { Card } from '@/design-system/primitives/Card';
import { cn } from '@/utils/cn';

export interface Control {
  id: string; label: string; min: number; max: number; step: number; value: number; format: (v: number) => string;
}

interface Props {
  title: string;
  caption: string;
  controls?: Control[];
  values?: Record<string, number>;
  onChange?: (id: string, value: number) => void;
  readout?: string[];
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function StageFrame({ title, caption, controls = [], values = {}, onChange, readout = [], actions, children, className }: Props) {
  return (
    <Card className={cn('space-y-3 p-3 sm:p-4', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
        <span className="text-[11px] text-muted">Interactive</span>
      </div>
      <div className="relative h-[320px] overflow-hidden rounded-xl border border-line/60 bg-bg/70 sm:h-[380px]">{children}</div>
      {controls.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {controls.map((c) => {
            const v = values[c.id] ?? c.value;
            return (
              <label key={c.id} className="space-y-1 text-xs text-muted">
                <span className="flex justify-between gap-2">
                  <span>{c.label}</span>
                  <span className="tabular-nums text-ink">{c.format(v)}</span>
                </span>
                <input
                  type="range" min={c.min} max={c.max} step={c.step} value={v}
                  onChange={(e) => onChange?.(c.id, Number(e.target.value))}
                  className="w-full accent-[rgb(var(--c-accent))]"
                />
              </label>
            );
          })}
        </div>
      )}
      {actions}
      {readout.length > 0 && (
        <ul className="space-y-1 text-sm tabular-nums" aria-live="polite">
          {readout.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
      <p className="text-[11px] leading-snug text-muted">{caption}</p>
    </Card>
  );
}