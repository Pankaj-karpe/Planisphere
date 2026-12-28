import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { GlassPanel } from '@/design-system/primitives/GlassPanel';
import { SkyDome, type DomeMarker, type DomeSelection } from '@/engine/sky-dome/SkyDome';
import { TimeScrubber } from '@/engine/sky-dome/TimeScrubber';
import { useSkyTime } from '@/hooks/useSkyTime';
import type { Place } from '@/state/locationStore';
import type { SkyTarget } from '@/types/sky';
import { compassDirection } from '@/utils/astro';

const KIND_LABEL = { sun: 'Sun', moon: 'Moon', planet: 'Planet', star: 'Star', deep_sky: 'Deep-sky object' } as const;

export default function SkyDomePanel({ place, deepSky }: { place: Place; deepSky: SkyTarget[] }) {
  const time = useSkyTime();
  const boxRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(true);
  const [labels, setLabels] = useState(true);
  const [selection, setSelection] = useState<DomeSelection | null>(null);

  const markers = useMemo<DomeMarker[]>(
    () =>
      deepSky.flatMap((t) =>
        t.ra_deg != null && t.dec_deg != null ? [{ slug: t.slug, name: t.name, ra: t.ra_deg, dec: t.dec_deg }] : [],
      ),
    [deepSky],
  );

  const toggleFullscreen = (): void => {
    const el = boxRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => undefined);
    }
  };

  return (
    <div ref={boxRef} className="relative h-[72dvh] min-h-[420px] overflow-hidden rounded-2xl border border-line/60 bg-bg">
      <SkyDome
        lat={place.lat} lon={place.lon} time={time} deepSky={markers}
        showLines={lines} showLabels={labels} onSelect={setSelection}
      />
      <div className="absolute left-3 top-3 flex flex-wrap gap-2">
        <GlassPanel className="flex gap-2 p-2">
          <Button size="sm" variant={lines ? 'primary' : 'secondary'} aria-pressed={lines} onClick={() => setLines((v) => !v)}>Constellations</Button>
          <Button size="sm" variant={labels ? 'primary' : 'secondary'} aria-pressed={labels} onClick={() => setLabels((v) => !v)}>Labels</Button>
          <Button size="sm" variant="secondary" onClick={toggleFullscreen}>Fullscreen</Button>
        </GlassPanel>
      </div>
      {selection && (
        <GlassPanel className="absolute right-3 top-3 max-w-[16rem] space-y-1">
          <p className="text-xs text-muted">{KIND_LABEL[selection.kind]}</p>
          <p className="font-medium">{selection.name}</p>
          <p className="text-xs text-muted">
            {selection.altDeg >= 0
              ? `${Math.round(selection.altDeg)}° up, toward ${compassDirection(selection.azDeg)}`
              : 'Below the horizon'}
          </p>
          <Link to={`/objects/${selection.slug}`} className="text-sm text-accent underline underline-offset-4">Open details</Link>
        </GlassPanel>
      )}
      <TimeScrubber className="absolute inset-x-3 bottom-3" />
    </div>
  );
}