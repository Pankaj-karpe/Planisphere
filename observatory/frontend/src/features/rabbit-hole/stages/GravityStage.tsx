import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { clamp } from '@/engine/core/astroMath';
import { glow, rgba, TAU, useCanvasLoop, type Frame } from '@/features/rabbit-hole/stages/canvasKit';
import {
  C, G, M_EARTH, R_EARTH_M, escapeVelocity, formatMass, formatMeters, schwarzschildRadius,
} from '@/features/rabbit-hole/stages/physics';
import { StageFrame, type Control } from '@/features/rabbit-hole/stages/StageFrame';

export type GravityPreset = 'earth-moon' | 'compact' | 'gr';

interface PresetDef { names: [string, string]; a: [number, number]; b: [number, number]; photoA: boolean; text: string }
const PRESETS: Record<GravityPreset, PresetDef> = {
  'earth-moon': { names: ['Earth', 'Moon'], a: [0, 0], b: [Math.log10(0.0123), Math.log10(0.2727)], photoA: true,
    text: 'Earth and the Moon. Drag either one; change their mass and radius.' },
  compact: { names: ['Compact star', 'Planet'], a: [Math.log10(466_000), Math.log10(0.00157)], b: [-1, -0.5], photoA: false,
    text: 'A 1.4 solar-mass neutron star about 10 km in radius. Shrink its radius below the Schwarzschild radius to see a black hole.' },
  gr: { names: ['Mass A', 'Mass B'], a: [3, 0.2], b: [0, 0], photoA: false,
    text: 'Heavier masses bend the sheet more, and the probe is deflected more strongly.' },
};

interface Vec { x: number; y: number }
// Schematic well: depth = mu / sqrt(d^2 + eps^2). mu grows with log(mass); eps is the well width.
const mu = (logM: number): number => 0.6 + 0.45 * (logM + 2);
const eps = (logR: number, m: number): number => {
  const t = clamp((logR + 2.5) / 3.5, 0, 1);
  return Math.max(0.2 + 0.7 * t * t, m / 7);
};
const bodyPx = (logR: number): number => clamp(0.5 * 10 ** (0.55 * logR), 0.18, 2);

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}

export default function GravityStage({ preset = 'earth-moon' }: { preset?: GravityPreset }) {
  const def = PRESETS[preset];
  const initial = useMemo(() => ({ mA: def.a[0], rA: def.a[1], mB: def.b[0], rB: def.b[1] }), [def]);
  const [v, setV] = useState(initial);
  const live = useRef(v);
  live.current = v;
  const bodies = useRef<[Vec, Vec]>([{ x: -3, y: 0 }, { x: 5.5, y: -2.5 }]);
  const probe = useRef({ x: 0, y: 0, vx: 0, vy: 0, trail: [] as Vec[], armed: true });
  const proj = useRef({ cx: 0, cy: 0, S: 1 });
  const images = useRef<{ earth: HTMLImageElement | null; moon: HTMLImageElement | null }>({ earth: null, moon: null });
  const dragging = useRef<0 | 1 | null>(null);

  useEffect(() => {
    if (preset === 'earth-moon') images.current = { earth: loadImage('/textures/planets/earth.jpg'), moon: loadImage('/textures/planets/moon.jpg') };
    else images.current = { earth: null, moon: null };
  }, [preset]);

  const params = (s: typeof v) => {
    const mA = mu(s.mA); const mB = mu(s.mB);
    return { mA, mB, eA: eps(s.rA, mA), eB: eps(s.rB, mB) };
  };

  const resetProbe = (): void => {
    const p = params(live.current);
    const a = bodies.current[0];
    const d = 3.2;
    const accel = (p.mA * d) / (d * d + p.eA * p.eA) ** 1.5;
    probe.current = { x: a.x + d, y: a.y, vx: 0, vy: -Math.sqrt(d * accel), trail: [], armed: true };
  };
  useEffect(resetProbe, []); // eslint-disable-line react-hooks/exhaustive-deps

  const draw = (f: Frame): void => {
    const { ctx, w, h, pal, dt } = f;
    const s = live.current;
    const p = params(s);
    const S = Math.min(w / 24, h / 14);
    const cx = w / 2; const cy = h * 0.46;
    proj.current = { cx, cy, S };
    const fy = (y: number): number => 1 / (1 - 0.035 * y);
    const height = (x: number, y: number): number => {
      const [A, B] = bodies.current;
      return -p.mA / Math.sqrt((x - A.x) ** 2 + (y - A.y) ** 2 + p.eA ** 2)
        - p.mB / Math.sqrt((x - B.x) ** 2 + (y - B.y) ** 2 + p.eB ** 2);
    };
    const pr = (x: number, y: number): [number, number, number] => {
      const k = fy(y);
      return [cx + S * x * k, cy + S * k * (0.42 * y - 0.62 * height(x, y)), k];
    };

    // physics: the probe rolls on the sheet (an analogy for orbital motion)
    const pb = probe.current;
    const steps = Math.min(8, Math.round(dt * 240));
    for (let i = 0; i < steps; i += 1) {
      const [A, B] = bodies.current;
      let ax = 0; let ay = 0;
      for (const [body, m, e] of [[A, p.mA, p.eA], [B, p.mB, p.eB]] as const) {
        const dx = body.x - pb.x; const dy = body.y - pb.y;
        const d2 = dx * dx + dy * dy;
        const a = m / (d2 + e * e) ** 1.5;
        ax += a * dx; ay += a * dy;
      }
      pb.vx += ax / 240; pb.vy += ay / 240;
      pb.x += pb.vx / 240; pb.y += pb.vy / 240;
    }
    if (!Number.isFinite(pb.x) || Math.abs(pb.x) > 14 || Math.abs(pb.y) > 14) resetProbe();
    if (steps > 0 && f.t % 0.03 < dt) {
      pb.trail.push({ x: pb.x, y: pb.y });
      if (pb.trail.length > 260) pb.trail.shift();
    }

    // grid
    ctx.lineWidth = 1;
    const lines = 17;
    for (const vertical of [false, true]) {
      for (let li = 0; li < lines; li += 1) {
        const c = -10 + (li * 20) / (lines - 1);
        ctx.beginPath();
        for (let si = 0; si <= 48; si += 1) {
          const u = -10 + (si * 20) / 48;
          const [sx, sy] = vertical ? pr(c, u) : pr(u, c);
          if (si === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        const k = fy(vertical ? 0 : c);
        ctx.strokeStyle = rgba(pal.accent, clamp(0.2 + 0.25 * k, 0.15, 0.6));
        ctx.stroke();
      }
    }

    // probe trail
    if (pb.trail.length > 1) {
      ctx.beginPath();
      pb.trail.forEach((t, i) => { const [sx, sy] = pr(t.x, t.y); if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
      ctx.strokeStyle = rgba(pal.warm, 0.8);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const [px, py] = pr(pb.x, pb.y);
    glow(ctx, px, py, 12, pal.warm, 0.9);
    ctx.fillStyle = rgba(pal.text, 1);
    ctx.beginPath(); ctx.arc(px, py, 3, 0, TAU); ctx.fill();

    // bodies, far one first
    const order = bodies.current.map((b, i) => ({ b, i })).sort((a, b) => a.b.y - b.b.y);
    for (const { b, i } of order) {
      const [sx, sy, k] = pr(b.x, b.y);
      const logR = i === 0 ? s.rA : s.rB;
      const logM = i === 0 ? s.mA : s.mB;
      const r = S * k * bodyPx(logR);
      const isBH = i === 0 && 10 ** logR * R_EARTH_M <= schwarzschildRadius(10 ** logM * M_EARTH);
      ctx.save();
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.clip();
      const img = i === 0 && def.photoA ? images.current.earth : i === 1 && preset === 'earth-moon' ? images.current.moon : null;
      if (isBH) { ctx.fillStyle = '#000'; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r); }
      else if (img && img.complete && img.naturalWidth > 0) {
        const sw = img.naturalWidth * 0.5; const sh = img.naturalHeight;
        ctx.drawImage(img, img.naturalWidth * 0.25 + Math.sin(f.t * 0.1) * img.naturalWidth * 0.05, 0, sw, sh, sx - r, sy - r, 2 * r, 2 * r);
      } else {
        const g = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
        g.addColorStop(0, rgba(i === 0 ? pal.accent : pal.muted, 1));
        g.addColorStop(1, 'rgba(0,0,0,0.9)');
        ctx.fillStyle = g; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
      }
      const shade = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.2, sx, sy, r * 1.1);
      shade.addColorStop(0, 'rgba(255,255,255,0.12)'); shade.addColorStop(1, 'rgba(0,0,0,0.65)');
      ctx.fillStyle = shade; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
      ctx.restore();
      if (isBH) { ctx.strokeStyle = rgba(pal.warm, 0.9); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r + 2, 0, TAU); ctx.stroke(); }
      ctx.fillStyle = rgba(pal.text, 0.9);
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(def.names[i] ?? '', sx, sy + r + 16);
    }
  };

  const { ref } = useCanvasLoop(draw);

  // drag the masses around the sheet
  const unproject = (sx: number, sy: number): Vec => {
    const { cx, cy, S } = proj.current;
    let x = 0; let y = 0;
    let k = 1;
    const [A, B] = bodies.current;
    const p = params(live.current);
    for (let i = 0; i < 4; i += 1) {
      x = (sx - cx) / (S * k);
      const hh = -p.mA / Math.sqrt((x - A.x) ** 2 + (y - A.y) ** 2 + p.eA ** 2) - p.mB / Math.sqrt((x - B.x) ** 2 + (y - B.y) ** 2 + p.eB ** 2);
      y = ((sy - cy) / (S * k) + 0.62 * hh) / 0.42;
      k = 1 / (1 - 0.035 * clamp(y, -10, 10));
    }
    return { x: clamp(x, -9, 9), y: clamp(y, -9, 9) };
  };
  const down = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - r.left; const sy = e.clientY - r.top;
    const { cx, cy, S } = proj.current;
    let best: 0 | 1 | null = null; let bestD = 40 * 40;
    ([0, 1] as const).forEach((i) => {
      const b = bodies.current[i];
      const k = 1 / (1 - 0.035 * b.y);
      const hh = -(params(live.current).mA) / 1; // only used for a rough vertical offset below
      void hh;
      const px = cx + S * b.x * k;
      const py = cy + S * k * 0.42 * b.y;
      const d = (px - sx) ** 2 + (py - sy) ** 2;
      if (d < bestD * 4) { best = i; bestD = d / 4; }
    });
    if (best !== null) { dragging.current = best; e.currentTarget.setPointerCapture(e.pointerId); }
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>): void => {
    if (dragging.current === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    bodies.current[dragging.current] = unproject(e.clientX - r.left, e.clientY - r.top);
  };
  const up = (): void => { dragging.current = null; };

  const controls: Control[] = [
    { id: 'mA', label: `${def.names[0]} mass`, min: -2, max: 6, step: 0.01, value: v.mA, format: (x) => `${formatMass(10 ** x)} M⊕` },
    { id: 'rA', label: `${def.names[0]} radius`, min: -4, max: 1, step: 0.01, value: v.rA, format: (x) => `${(10 ** x).toPrecision(3)} R⊕` },
    { id: 'mB', label: `${def.names[1]} mass`, min: -2, max: 6, step: 0.01, value: v.mB, format: (x) => `${formatMass(10 ** x)} M⊕` },
    { id: 'rB', label: `${def.names[1]} radius`, min: -4, max: 1, step: 0.01, value: v.rB, format: (x) => `${(10 ** x).toPrecision(3)} R⊕` },
  ];

  const massKg = 10 ** v.mA * M_EARTH;
  const radiusM = 10 ** v.rA * R_EARTH_M;
  const rs = schwarzschildRadius(massKg);
  const readout = [
    `${def.names[0]}: ${(massKg).toExponential(2)} kg, radius ${formatMeters(radiusM)}.`,
    `Escape speed at its surface: ${(escapeVelocity(massKg, radiusM) / 1000).toLocaleString(undefined, { maximumSignificantDigits: 4 })} km/s (light: ${(C / 1000).toLocaleString()} km/s).`,
    `Schwarzschild radius 2GM/c²: ${formatMeters(rs)}.${radiusM <= rs ? ' The radius is smaller than this, so it is a black hole.' : ''}`,
    `G = ${G.toExponential(4)} m³ kg⁻¹ s⁻².`,
  ];

  return (
    <StageFrame
      title="Gravity as curved space"
      caption={`${def.text} A rubber-sheet picture is an analogy: it is drawn schematically and not to scale. The numbers below it use the real formulas.`}
      controls={controls}
      values={v}
      onChange={(id, value) => setV((s) => ({ ...s, [id]: value }))}
      readout={readout}
      actions={
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={resetProbe}>Relaunch probe</Button>
          <Button size="sm" variant="ghost" onClick={() => { setV(initial); bodies.current = [{ x: -3, y: 0 }, { x: 5.5, y: -2.5 }]; resetProbe(); }}>Reset</Button>
        </div>
      }
    >
      <canvas
        ref={ref}
        role="img"
        aria-label="A grid sheet bent by two masses, with a small probe orbiting. Drag a mass to move it."
        className="absolute inset-0 h-full w-full cursor-grab touch-none"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      />
    </StageFrame>
  );
}