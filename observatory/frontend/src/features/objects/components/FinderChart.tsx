import { useEffect, useRef, useState } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { readRgbVar } from '@/design-system/tokens/colors';
import { DEG, clamp } from '@/engine/core/astroMath';
import { ciToRgb, loadSkyData, type SkyData } from '@/engine/core/skyData';
import { useSettingsStore } from '@/state/settingsStore';

interface Props { ra: number; dec: number; label: string }

const FOVS = [8, 15, 30, 60] as const;

/** North-up, east-left sky chart (stereographic) built from the real star catalog. */
export function FinderChart({ ra, dec, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useSettingsStore((s) => s.theme);
  const [data, setData] = useState<SkyData | null>(null);
  const [failed, setFailed] = useState(false);
  const [fov, setFov] = useState<number>(15);
  const [lines, setLines] = useState(true);
  const [size, setSize] = useState(420);

  useEffect(() => {
    let cancelled = false;
    loadSkyData()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const parent = canvas?.parentElement;
    if (!parent) return undefined;
    const observer = new ResizeObserver(() => setSize(Math.round(clamp(parent.clientWidth, 240, 560))));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !data) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const night = theme === 'night';
    const [tr, tg, tb] = readRgbVar('--c-text');
    const [ar, ag, ab] = readRgbVar('--c-accent');
    const c = size / 2;
    const scale = c / (2 * Math.tan((fov * DEG) / 4));
    const a0 = ra * DEG;
    const d0 = dec * DEG;

    const project = (r: number, d: number): [number, number] | null => {
      const da = r * DEG - a0;
      const dd = d * DEG;
      const den = 1 + Math.sin(d0) * Math.sin(dd) + Math.cos(d0) * Math.cos(dd) * Math.cos(da);
      if (den < 0.05) return null;
      const k = 2 / den;
      const x = k * Math.cos(dd) * Math.sin(da);
      const y = k * (Math.cos(d0) * Math.sin(dd) - Math.sin(d0) * Math.cos(dd) * Math.cos(da));
      return [c - x * scale, c - y * scale]; // east is to the left
    };

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = night ? '#080000' : '#050814';
    ctx.fillRect(0, 0, size, size);

    if (lines) {
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.4)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const con of data.constellations) {
        for (const [ha, hb] of con.lines) {
          const sa = data.byHip.get(ha);
          const sb = data.byHip.get(hb);
          if (!sa || !sb) continue;
          const pa = project(sa.ra, sa.dec);
          const pb = project(sb.ra, sb.dec);
          if (!pa || !pb) continue;
          ctx.moveTo(pa[0], pa[1]);
          ctx.lineTo(pb[0], pb[1]);
        }
      }
      ctx.stroke();
    }

    for (const s of data.stars) {
      const p = project(s.ra, s.dec);
      if (!p || p[0] < -5 || p[0] > size + 5 || p[1] < -5 || p[1] > size + 5) continue;
      const radius = clamp(3.4 - s.mag * 0.42, 0.6, 4.2);
      const [r, g, b] = ciToRgb(s.ci);
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      ctx.fillStyle = night
        ? `rgb(${Math.round(lum * 255)},${Math.round(lum * 40)},${Math.round(lum * 26)})`
        : `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
      ctx.beginPath();
      ctx.arc(p[0], p[1], radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // target reticle
    ctx.strokeStyle = `rgb(${tr},${tg},${tb})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgb(${tr},${tg},${tb})`;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(label, c + 22, c - 18);
    ctx.fillText('N ↑', 10, 18);
    ctx.fillText('E ←', size - 36, size - 10);
  }, [data, size, fov, lines, theme, ra, dec, label]);

  if (failed) {
    return <p className="text-sm text-muted">Star data is missing (public/data/bright_stars.json), so no finder chart.</p>;
  }
  return (
    <div className="space-y-3">
      <div className="mx-auto" style={{ width: size }}>
        <canvas
          ref={ref}
          role="img"
          aria-label={`Finder chart centered on ${label}, field of view ${fov} degrees`}
          style={{ width: size, height: size }}
          className="rounded-xl border border-line/60"
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {FOVS.map((f) => (
          <Button key={f} size="sm" variant={fov === f ? 'primary' : 'secondary'} aria-pressed={fov === f} onClick={() => setFov(f)}>
            {f}°
          </Button>
        ))}
        <Button size="sm" variant={lines ? 'primary' : 'secondary'} aria-pressed={lines} onClick={() => setLines((v) => !v)}>
          Constellations
        </Button>
      </div>
    </div>
  );
}