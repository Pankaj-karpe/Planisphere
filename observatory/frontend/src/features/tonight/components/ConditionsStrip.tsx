import { Card } from '@/design-system/primitives/Card';
import { MoonGlyph } from '@/features/tonight/components/MoonGlyph';
import { useSettingsStore } from '@/state/settingsStore';
import type { TonightResponse } from '@/types/sky';
import { formatClock } from '@/utils/format';

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-1 p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <div className="text-sm">{children}</div>
    </Card>
  );
}

const KIND: Record<string, string> = {
  astronomical: 'fully dark', nautical: 'nautical twilight only', civil: 'civil twilight only',
};

export function ConditionsStrip({ data }: { data: TonightResponse }) {
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const t = (iso: string | null): string => (iso ? formatClock(iso, hour12) : '—');
  const dark = data.dark_window;
  const pct = Math.round(data.moon.illumination * 100);
  const glare = pct >= 60 ? 'Bright Moon: faint objects wash out' : pct >= 25 ? 'Moderate moonlight' : 'Dark skies from the Moon';

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Tile label="Dark sky window">
        {dark ? (
          <>
            <p className="text-base font-medium">{t(dark.start)} – {t(dark.end)}</p>
            <p className="text-xs text-muted">{KIND[dark.kind] ?? dark.kind}</p>
          </>
        ) : (
          <p className="text-warning">It never gets dark tonight at this latitude.</p>
        )}
      </Tile>
      <Tile label="Sun">
        <p>Sets {t(data.sunset)}</p>
        <p className="text-muted">Rises {t(data.sunrise)}</p>
      </Tile>
      <Tile label="Moon">
        <div className="flex items-center gap-3">
          <MoonGlyph illumination={data.moon.illumination} />
          <div>
            <p className="font-medium">{data.moon.phase_name}, {pct}%</p>
            <p className="text-xs text-muted">{glare}</p>
          </div>
        </div>
      </Tile>
      <Tile label="Moonrise / moonset">
        <p>Rises {t(data.moon.rise)}</p>
        <p className="text-muted">Sets {t(data.moon.set)}</p>
      </Tile>
    </div>
  );
}