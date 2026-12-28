import type { UsageOut } from '@/features/ask-the-sky/types';
import { cn } from '@/utils/cn';

const fmt = (n: number): string => new Intl.NumberFormat().format(n);

export function UsagePill({ usage }: { usage: UsageOut | undefined }) {
  if (!usage || usage.limit_tokens <= 0) return null;
  const pct = Math.min(100, Math.round((usage.used_tokens / usage.limit_tokens) * 100));
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-full border border-line/70 bg-[#0b0e17]/70 px-2.5 py-1 text-[11px] tabular-nums text-[#F3F5F8]',
        pct >= 90 && 'border-warning/60 text-warning',
      )}
      title="Tokens used today (UTC day)"
    >
      <svg viewBox="0 0 100 4" className="h-1 w-10" aria-hidden>
        <rect width="100" height="4" rx="2" fill="currentColor" opacity="0.2" />
        <rect width={pct} height="4" rx="2" fill="currentColor" />
      </svg>
      <span>{fmt(usage.used_tokens)} / {fmt(usage.limit_tokens)}</span>
    </div>
  );
}