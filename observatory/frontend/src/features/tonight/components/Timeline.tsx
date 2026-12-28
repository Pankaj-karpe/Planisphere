import { useSkyTime } from '@/hooks/useSkyTime';
import { useSettingsStore } from '@/state/settingsStore';
import type { TimelineItem } from '@/types/sky';
import { cn } from '@/utils/cn';
import { formatClock } from '@/utils/format';

const DOT: Record<string, string> = {
  sunset: 'bg-accent-warm', sunrise: 'bg-accent-warm', moonrise: 'bg-muted', moonset: 'bg-muted',
  dark_start: 'bg-accent', dark_end: 'bg-accent', planet: 'bg-success', meteor: 'bg-warning',
};

export function Timeline({ items }: { items: TimelineItem[] }) {
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const now = useSkyTime().getTime();
  const nextIndex = items.findIndex((i) => new Date(i.time).getTime() > now);

  if (items.length === 0) return <p className="text-sm text-muted">No events computed for this night.</p>;
  return (
    <ol className="relative space-y-1 border-l border-line/70 pl-5">
      {items.map((item, index) => {
        const past = new Date(item.time).getTime() <= now;
        return (
          <li key={`${item.time}-${item.type}-${item.title}`} className={cn('relative py-2', past && 'opacity-50')}>
            <span
              aria-hidden
              className={cn(
                'absolute -left-[26px] top-3.5 h-2.5 w-2.5 rounded-full',
                DOT[item.type] ?? 'bg-muted',
                index === nextIndex && 'ring-4 ring-accent/30',
              )}
            />
            <div className="flex items-baseline gap-3">
              <time dateTime={item.time} className="w-16 shrink-0 font-mono text-sm tabular-nums text-muted">
                {formatClock(item.time, hour12)}
              </time>
              <span className={cn('text-sm', index === nextIndex && 'font-medium text-ink')}>
                {item.title}
                {index === nextIndex && <span className="ml-2 text-xs text-accent">next</span>}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}