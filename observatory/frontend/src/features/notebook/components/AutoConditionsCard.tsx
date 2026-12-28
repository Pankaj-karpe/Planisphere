import { Card } from '@/design-system/primitives/Card';
import type { Conditions } from '@/features/notebook/types';
import { compassDirection } from '@/utils/astro';

const SKY = { daylight: 'Daylight', twilight: 'Twilight', dark: 'Dark sky' } as const;
const deg = (v: number | null): string => (v === null ? '—' : `${v.toFixed(1)}°`);

export function AutoConditionsCard({ c }: { c: Conditions }) {
  if (c.unavailable) return <Card><p className="text-sm text-muted">Conditions were not computed: {c.unavailable}</p></Card>;
  const rows: [string, string][] = [
    ['Sky', c.sky ? SKY[c.sky] : '—'],
    ['Moon', c.moonPhase ? `${c.moonPhase}${c.moonIllumination !== null ? `, ${Math.round(c.moonIllumination * 100)}% lit` : ''}` : '—'],
    ['Moon altitude', deg(c.moonAltitude)],
    ['Sun altitude', deg(c.sunAltitude)],
    ['Target altitude', c.targetAltitude === null ? '—' : `${deg(c.targetAltitude)}${c.targetAltitude <= 0 ? ' (below the horizon)' : ''}`],
    ['Direction', c.targetAzimuth === null ? '—' : `${compassDirection(c.targetAzimuth)} (${c.targetAzimuth.toFixed(0)}°)`],
    ['Distance from Moon', deg(c.targetMoonSeparation)],
  ];
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Conditions at that moment (computed)</h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-sm tabular-nums">{v}</dd></div>)}
      </dl>
      <p className="text-[11px] text-muted">Computed from your logged time and place. Cloud cover and local light pollution are not recorded.</p>
    </Card>
  );
}