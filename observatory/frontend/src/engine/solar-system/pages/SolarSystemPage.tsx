import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SOLAR_BODIES } from '@/data/solarSystem';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { GlassPanel } from '@/design-system/primitives/GlassPanel';
import { ORRERY_IDS, heliocentric } from '@/engine/core/ephemeris';
import { Orrery } from '@/engine/solar-system/Orrery';
import { BodyThumb } from '@/features/objects/components/BodyThumb';
import { MAX_TIME_MS, MIN_TIME_MS } from '@/state/timeStore';

const DAY_MS = 86_400_000;
const SPEEDS = [1, 10, 30, 100, 365] as const;
const clampMs = (ms: number): number => Math.min(MAX_TIME_MS, Math.max(MIN_TIME_MS, ms));
const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export default function SolarSystemPage() {
  const navigate = useNavigate();
  const [simMs, setSimMs] = useState(() => Date.now());
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(10); // days of simulated time per real second

  useEffect(() => {
    if (!playing) return undefined;
    const id = window.setInterval(() => setSimMs((ms) => clampMs(ms + speed * DAY_MS * 0.05)), 50);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Solar system, in motion</h1>
        <p className="text-sm text-muted">
          Planet positions are computed for the date below from orbital elements (accurate to roughly a degree).
          Distances use a square-root scale and the planets are drawn larger than life, or nothing would be visible.
        </p>
      </div>

      <div className="relative h-[68dvh] min-h-[420px] overflow-hidden rounded-2xl border border-line/60">
        <Orrery timeMs={simMs} onPick={(id) => navigate(`/objects/${id}`)} />
        <GlassPanel className="absolute inset-x-3 bottom-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant={playing ? 'primary' : 'secondary'} aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>
              {playing ? 'Pause' : 'Play'}
            </Button>
            <label className="flex items-center gap-2 text-xs text-muted">
              Speed
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="h-9 rounded-lg border border-line bg-surface-2 px-2 text-sm text-ink"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>{s === 365 ? '1 year / s' : `${s} day${s === 1 ? '' : 's'} / s`}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              Date
              <input
                type="date" min="2000-01-01" max="2049-12-31" value={isoDay(simMs)}
                onChange={(e) => {
                  const ms = Date.parse(`${e.target.value}T12:00:00Z`);
                  if (Number.isFinite(ms)) {
                    setPlaying(false);
                    setSimMs(clampMs(ms));
                  }
                }}
                className="h-9 rounded-lg border border-line bg-surface-2 px-2 text-sm text-ink"
              />
            </label>
            <Button size="sm" variant="ghost" onClick={() => { setPlaying(false); setSimMs(Date.now()); }}>Today</Button>
          </div>
        </GlassPanel>
      </div>

      <Card>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Distance from the Sun on {isoDay(simMs)}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ORRERY_IDS.map((id) => (
            <li key={id}>
              <Link to={`/objects/${id}`} className="flex items-center gap-3 rounded-xl p-1 hover:bg-surface-2">
                <BodyThumb body={SOLAR_BODIES[id]} size={40} />
                <span>
                  <span className="block text-sm font-medium">{SOLAR_BODIES[id].name}</span>
                  <span className="block text-xs tabular-nums text-muted">{heliocentric(id, simMs).r.toFixed(2)} AU</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}