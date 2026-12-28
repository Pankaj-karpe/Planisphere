import { useEffect, useRef, useState } from 'react';
import { GlassPanel } from '@/design-system/primitives/GlassPanel';
import { Button } from '@/design-system/primitives/Button';
import { useSkyTime } from '@/hooks/useSkyTime';
import { useSettingsStore } from '@/state/settingsStore';
import { useTimeStore } from '@/state/timeStore';

export function TimeScrubber({ className }: { className?: string }) {
  const customMs = useTimeStore((s) => s.customMs);
  const setCustom = useTimeStore((s) => s.setCustom);
  const shiftMinutes = useTimeStore((s) => s.shiftMinutes);
  const goLive = useTimeStore((s) => s.goLive);
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const skyDate = useSkyTime();
  const anchor = useRef(Date.now());
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    const id = window.setInterval(() => shiftMinutes(10), 100);
    return () => window.clearInterval(id);
  }, [playing, shiftMinutes]);

  const offsetMin = Math.max(-720, Math.min(720, Math.round((skyDate.getTime() - anchor.current) / 300_000) * 5));
  const label = new Intl.DateTimeFormat(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12,
  }).format(skyDate);

  return (
    <GlassPanel className={className}>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => shiftMinutes(-60)} aria-label="Back one hour">−1h</Button>
        <input
          type="range" min={-720} max={720} step={5} value={offsetMin}
          aria-label="Sky time"
          onChange={(e) => {
            setPlaying(false);
            setCustom(anchor.current + Number(e.target.value) * 60_000);
          }}
          className="min-w-[8rem] flex-1 accent-[rgb(var(--c-accent))]"
        />
        <Button size="sm" variant="secondary" onClick={() => shiftMinutes(60)} aria-label="Forward one hour">+1h</Button>
        <Button size="sm" variant="secondary" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>
          {playing ? 'Pause' : 'Time-lapse'}
        </Button>
        <Button
          size="sm"
          variant={customMs === null ? 'ghost' : 'primary'}
          onClick={() => {
            setPlaying(false);
            anchor.current = Date.now();
            goLive();
          }}
        >
          {customMs === null ? 'Live' : 'Back to live'}
        </Button>
        <span className="w-full text-center text-xs text-muted sm:w-auto" role="status">{label}</span>
      </div>
    </GlassPanel>
  );
}