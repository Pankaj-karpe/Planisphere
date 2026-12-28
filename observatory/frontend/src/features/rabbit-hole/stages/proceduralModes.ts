import { clamp } from '@/engine/core/astroMath';
import { glow, mix, mulberry32, rgba, TAU, type Frame, type RGB } from '@/features/rabbit-hole/stages/canvasKit';
import {
    fluxRatio, remnantRadiusLy, whiteDwarfRadiusKm,
} from '@/features/rabbit-hole/stages/physics';
import type { Control } from '@/features/rabbit-hole/stages/StageFrame';

export type ProcMode =
  | 'magnitude' | 'binary' | 'cloud' | 'fusion' | 'hr' | 'whitedwarf' | 'remnant'
  | 'onion' | 'accretion' | 'spin' | 'compact' | 'pulsar' | 'inspiral' | 'interferometer';
export type Params = Record<string, number>;
export interface StateBox { current: unknown }
export interface ModeDef {
  caption: string;
  controls: (slug: string) => Control[];
  draw: (f: Frame, p: Params, st: StateBox, slug: string) => void;
  readout: (p: Params, slug: string) => string[];
}

function getState<T>(box: StateBox, init: () => T): T {
  if (box.current === null || box.current === undefined) box.current = init();
  return box.current as T;
}
const ctl = (id: string, label: string, min: number, max: number, step: number, value: number, format: (v: number) => string): Control =>
  ({ id, label, min, max, step, value, format });
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const label = (f: Frame, text: string, x: number, y: number, align: CanvasTextAlign = 'center', alpha = 0.9): void => {
  f.ctx.font = '12px system-ui, sans-serif';
  f.ctx.textAlign = align;
  f.ctx.fillStyle = rgba(f.pal.text, alpha);
  f.ctx.fillText(text, x, y);
};

// ---------------------------------------------------------------- magnitude
const magnitude: ModeDef = {
  caption: 'Circle size and glow are schematic. The ratio uses the real definition: 5 magnitudes = a factor of 100 in brightness.',
  controls: () => [ctl('mag', 'Star magnitude', -2, 6, 0.01, 0, (v) => v.toFixed(2))],
  draw: (f, p) => {
    const { ctx, w, h, pal } = f;
    const fr = fluxRatio(6, p.mag ?? 0);
    const rBright = clamp(5 + 9 * Math.log10(1 + fr), 5, Math.min(w / 4, h * 0.42));
    glow(ctx, w * 0.28, h * 0.5, 22, pal.text, 0.5);
    ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(w * 0.28, h * 0.5, 3, 0, TAU); ctx.fill();
    glow(ctx, w * 0.72, h * 0.5, rBright * 2.4, pal.text, 0.55);
    ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(w * 0.72, h * 0.5, rBright * 0.45, 0, TAU); ctx.fill();
    label(f, 'magnitude 6 (faintest naked-eye stars)', w * 0.28, h * 0.5 + 46);
    label(f, `magnitude ${(p.mag ?? 0).toFixed(2)}`, w * 0.72, h * 0.5 + rBright * 2.4 + 18);
  },
  readout: (p) => {
    const fr = fluxRatio(6, p.mag ?? 0);
    return [
      `A magnitude ${(p.mag ?? 0).toFixed(2)} star is ${fr < 10 ? fr.toFixed(2) : Math.round(fr).toLocaleString()}× brighter than a magnitude 6 star.`,
      'Reference points: Sirius −1.46, Vega 0.03, Polaris about 2.0.',
    ];
  },
};

// ---------------------------------------------------------------- binary
const binary: ModeDef = {
  caption: 'Circular orbits, schematic. Both stars circle their common centre of mass (the barycentre).',
  controls: () => [ctl('q', 'Mass of the second star (relative to the first)', 0.1, 1, 0.01, 0.5, (v) => `${v.toFixed(2)}×`)],
  draw: (f, p, st) => {
    const { ctx, w, h, pal, dt } = f;
    const s = getState(st, () => ({ ang: 0, t1: [] as [number, number][], t2: [] as [number, number][] }));
    s.ang += dt * 0.8;
    const q = p.q ?? 0.5; const a = Math.min(w, h) * 0.34;
    const r1 = (a * q) / (1 + q); const r2 = a / (1 + q);
    const cx = w / 2; const cy = h / 2;
    const p1: [number, number] = [cx - r1 * Math.cos(s.ang), cy - r1 * Math.sin(s.ang)];
    const p2: [number, number] = [cx + r2 * Math.cos(s.ang), cy + r2 * Math.sin(s.ang)];
    for (const [tr, pt] of [[s.t1, p1], [s.t2, p2]] as const) { tr.push([pt[0], pt[1]]); if (tr.length > 160) tr.shift(); }
    ctx.setLineDash([4, 6]); ctx.strokeStyle = rgba(pal.muted, 0.4); ctx.lineWidth = 1;
    for (const r of [r1, r2]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const [tr, c] of [[s.t1, pal.accent], [s.t2, pal.warm]] as const) {
      ctx.beginPath(); tr.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = rgba(c, 0.5); ctx.stroke();
    }
    ctx.strokeStyle = rgba(pal.text, 0.7); ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6); ctx.stroke();
    glow(ctx, p1[0], p1[1], 34, pal.accent, 0.5); ctx.fillStyle = rgba(pal.accent, 1); ctx.beginPath(); ctx.arc(p1[0], p1[1], 14, 0, TAU); ctx.fill();
    const r = 8 + 6 * q ** (1 / 3);
    glow(ctx, p2[0], p2[1], r * 2.4, pal.warm, 0.5); ctx.fillStyle = rgba(pal.warm, 1); ctx.beginPath(); ctx.arc(p2[0], p2[1], r, 0, TAU); ctx.fill();
    label(f, 'barycentre', cx, cy + 20, 'center', 0.7);
  },
  readout: (p) => [`The lighter star moves on an orbit ${(1 / (p.q ?? 0.5)).toFixed(1)}× larger than the heavier one: they balance like a seesaw.`],
};

// ---------------------------------------------------------------- cloud
interface Pt { a: number; u: number; ph: number }
const cloud: ModeDef = {
  caption: 'Schematic: gravity gathers a cold gas cloud into a dense, hot core. Real collapse takes hundreds of thousands of years.',
  controls: () => [ctl('collapse', 'Collapse', 0, 1, 0.005, 0.15, pct)],
  draw: (f, p, st) => {
    const { ctx, w, h, t, pal } = f;
    const s = getState(st, () => { const r = mulberry32(5); return { pts: Array.from({ length: 380 }, (): Pt => ({ a: r() * TAU, u: Math.sqrt(r()), ph: r() * TAU })) }; });
    const c = p.collapse ?? 0; const cx = w / 2; const cy = h / 2;
    const R = Math.min(w, h) * 0.44 * (1 - 0.88 * c);
    glow(ctx, cx, cy, R * 1.5 + 30, pal.accent, 0.12 * (1 - c));
    for (const pt of s.pts) {
      const ang = pt.a + (t * 0.05 * (1 + 3 * c)) / (0.3 + pt.u);
      const rr = R * pt.u * (1 + 0.05 * Math.sin(t + pt.ph));
      const hot = clamp(c * (1 - pt.u) * 1.6, 0, 1);
      const col: RGB = mix(pal.accent, pal.warm, hot);
      ctx.fillStyle = rgba(col, 0.35 + 0.5 * hot);
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.8, 1 + 1.6 * (1 - pt.u) * c, 0, TAU); ctx.fill();
    }
    glow(ctx, cx, cy, 14 + 70 * c * c, pal.warm, 0.15 + 0.85 * c * c);
  },
  readout: (p) => {
    const c = p.collapse ?? 0;
    return [c < 0.3 ? 'A cold, thin cloud: gravity is only just winning.' : c < 0.7 ? 'Clumps pull inward and the gas heats up.' : c < 0.95 ? 'A dense, hot core: a protostar.' : 'Fusion starts once the core reaches roughly 10 million K or more.'];
  },
};

// ---------------------------------------------------------------- fusion
interface Proton { x: number; y: number; dx: number; dy: number; mag: number; he: boolean; age: number }
const fusion: ModeDef = {
  caption: 'Schematic: real hydrogen fusion needs four protons and several steps (and quantum tunnelling), not a single collision.',
  controls: () => [ctl('temp', 'Core temperature', 1, 20, 0.1, 8, (v) => `${v.toFixed(1)} million K`)],
  draw: (f, p, st) => {
    const { ctx, w, h, pal, dt, t } = f;
    const s = getState(st, () => {
      const r = mulberry32(9);
      const mk = (): Proton => { const a = r() * TAU; return { x: r() * w, y: r() * h, dx: Math.cos(a), dy: Math.sin(a), mag: 0.5 + r(), he: false, age: 0 }; };
      return { ps: Array.from({ length: 34 }, mk), fused: 0, respawn: [] as number[], mk, flashes: [] as { x: number; y: number; life: number }[] };
    });
    const scale = 40 * Math.sqrt(p.temp ?? 8);
    for (const q of s.ps) {
      q.x += q.dx * q.mag * scale * dt; q.y += q.dy * q.mag * scale * dt;
      if (q.x < 6 || q.x > w - 6) { q.dx *= -1; q.x = clamp(q.x, 6, w - 6); }
      if (q.y < 6 || q.y > h - 6) { q.dy *= -1; q.y = clamp(q.y, 6, h - 6); }
      if (q.he) q.age += dt;
    }
    for (let i = 0; i < s.ps.length; i += 1) for (let j = i + 1; j < s.ps.length; j += 1) {
      const a = s.ps[i]; const b = s.ps[j];
      if (!a || !b || a.he || b.he || dt === 0) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 11) {
        const rel = Math.hypot(a.dx * a.mag - b.dx * b.mag, a.dy * a.mag - b.dy * b.mag) * scale;
        if (Math.random() < clamp((rel - 100) / 200, 0, 1) * 0.6) {
          a.he = true; a.age = 0; s.fused += 1; s.flashes.push({ x: a.x, y: a.y, life: 1 });
          s.ps.splice(j, 1); s.respawn.push(t + 1.5); break;
        }
      }
    }
    s.ps = s.ps.filter((q) => !(q.he && q.age > 3));
    while (s.respawn.length > 0 && (s.respawn[0] ?? Infinity) < t) { s.respawn.shift(); s.ps.push(s.mk()); }
    for (const q of s.ps) {
      glow(ctx, q.x, q.y, q.he ? 20 : 10, q.he ? pal.warm : pal.accent, q.he ? 0.7 : 0.5);
      ctx.fillStyle = rgba(q.he ? pal.warm : pal.accent, 1); ctx.beginPath(); ctx.arc(q.x, q.y, q.he ? 7 : 4, 0, TAU); ctx.fill();
    }
    s.flashes = s.flashes.filter((fl) => (fl.life -= dt * 1.5) > 0);
    for (const fl of s.flashes) glow(ctx, fl.x, fl.y, 60 * (1 - fl.life) + 10, pal.text, fl.life * 0.8);
    label(f, `Fusions so far: ${s.fused}`, 70, 20, 'left');
    label(f, 'protons (blue) fuse into a heavier nucleus (orange)', w - 10, h - 12, 'right', 0.7);
  },
  readout: (p) => [`At ${(p.temp ?? 8).toFixed(1)} million K protons move ${(p.temp ?? 8) < 6 ? 'too slowly to fuse often' : 'fast enough to fuse regularly'}. The Sun's core is about 15 million K.`],
};

// ---------------------------------------------------------------- hr
const FOCUS: Record<string, string> = {
  'main-sequence': 'ms', 'stellar-mass': 'ms', 'hr-diagram': 'ms', 'red-giant': 'giants', supergiant: 'super', 'massive-stars': 'super',
};
const hr: ModeDef = {
  caption: 'Schematic H–R diagram (hot stars on the left). The main-sequence line uses rough scaling laws, so treat the numbers as approximate.',
  controls: () => [ctl('mass', 'Main-sequence star mass', 0.5, 40, 0.1, 1, (v) => `${v.toFixed(1)} M☉`)],
  draw: (f, p, st, slug) => {
    const { ctx, w, h, pal } = f;
    void st;
    const L = 46; const T = 14; const Rr = 14; const B = 30;
    const X = (logT: number): number => L + ((4.7 - logT) / 1.3) * (w - L - Rr);
    const Y = (logL: number): number => T + ((6.3 - logL) / 10.5) * (h - T - B);
    const focus = FOCUS[slug] ?? 'ms';
    ctx.strokeStyle = rgba(pal.muted, 0.5); ctx.lineWidth = 1; ctx.strokeRect(L, T, w - L - Rr, h - T - B);
    ctx.font = '11px system-ui, sans-serif';
    for (const [logT, name] of [[4.6, '40,000 K'], [4.0, '10,000 K'], [3.7, '5,000 K'], [3.48, '3,000 K']] as const) { label(f, name, X(logT), h - 14, 'center', 0.7); }
    for (const [logL, name] of [[-3, '10⁻³'], [0, '1'], [3, '10³'], [6, '10⁶']] as const) { label(f, name, L - 6, Y(logL) + 4, 'right', 0.7); }
    label(f, 'Luminosity (Sun = 1)', 8, T + 12, 'left', 0.7);
    const region = (cx: number, cy: number, rx: number, ry: number, name: string, key: string): void => {
      ctx.fillStyle = rgba(focus === key ? pal.warm : pal.accent, focus === key ? 0.35 : 0.12);
      ctx.beginPath(); ctx.ellipse(X(cx), Y(cy), (rx / 1.3) * (w - L - Rr), (ry / 10.5) * (h - T - B), 0, 0, TAU); ctx.fill();
      label(f, name, X(cx), Y(cy) + 4, 'center', focus === key ? 1 : 0.7);
    };
    region(3.8, 5.0, 0.45, 0.6, 'Supergiants', 'super');
    region(3.62, 2.4, 0.12, 1.0, 'Red giants', 'giants');
    region(4.2, -2.5, 0.35, 0.6, 'White dwarfs', 'wd');
    ctx.beginPath();
    for (let m = 0.4; m <= 60; m *= 1.08) { const x = X(Math.log10(5772) + 0.5 * Math.log10(m)); const y = Y(3.5 * Math.log10(m)); if (m === 0.4) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.strokeStyle = rgba(focus === 'ms' ? pal.warm : pal.accent, 0.9); ctx.lineWidth = focus === 'ms' ? 3 : 2; ctx.stroke();
    label(f, 'Main sequence', X(4.35), Y(3.8) - 10, 'center', focus === 'ms' ? 1 : 0.7);
    const m = p.mass ?? 1;
    const mx = X(Math.log10(5772) + 0.5 * Math.log10(m)); const my = Y(3.5 * Math.log10(m));
    glow(ctx, mx, my, 22, pal.warm, 0.8); ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(mx, my, 4, 0, TAU); ctx.fill();
    const sx = X(3.76); const sy = Y(0);
    ctx.strokeStyle = rgba(pal.text, 0.8); ctx.beginPath(); ctx.arc(sx, sy, 7, 0, TAU); ctx.stroke(); label(f, 'Sun', sx + 22, sy + 4, 'left');
  },
  readout: (p) => {
    const m = p.mass ?? 1;
    const lum = m ** 3.5; const temp = 5772 * m ** 0.5; const gyr = 10 * m ** -2.5;
    return [
      `About ${m.toFixed(1)} M☉ → roughly ${lum < 10 ? lum.toFixed(2) : Math.round(lum).toLocaleString()} L☉ and ${Math.round(temp).toLocaleString()} K at the surface.`,
      `Main-sequence lifetime: roughly ${gyr >= 0.1 ? `${gyr.toFixed(1)} billion` : `${(gyr * 1000).toFixed(1)} million`} years (approximate).`,
    ];
  },
};

// ---------------------------------------------------------------- whitedwarf
const whitedwarf: ModeDef = {
  caption: 'Simple mass–radius relation for a white dwarf. As the mass nears about 1.4 solar masses, electron degeneracy pressure can no longer hold it up.',
  controls: () => [ctl('mass', 'White dwarf mass', 0.2, 1.43, 0.005, 0.6, (v) => `${v.toFixed(2)} M☉`)],
  draw: (f, p) => {
    const { ctx, w, h, pal } = f;
    const m = p.mass ?? 0.6; const rk = whiteDwarfRadiusKm(m);
    const half = w * 0.42; const scale = 50 / 6371; // px per km; Earth radius = 50 px
    const cy = h * 0.5; const ex = half * 0.45; const wx = half * 0.45 + 130;
    ctx.fillStyle = rgba(pal.accent, 0.35); ctx.strokeStyle = rgba(pal.accent, 1);
    ctx.beginPath(); ctx.arc(ex, cy, 50, 0, TAU); ctx.fill(); ctx.stroke(); label(f, 'Earth (6,371 km)', ex, cy + 72);
    glow(ctx, wx, cy, rk * scale * 2 + 14, pal.text, 0.5);
    ctx.fillStyle = rgba(pal.text, 0.95); ctx.beginPath(); ctx.arc(wx, cy, Math.max(2, rk * scale), 0, TAU); ctx.fill(); label(f, 'white dwarf', wx, cy + 72);
    const L = w * 0.58; const Wd = w * 0.36; const Ht = h * 0.62; const T0 = h * 0.14;
    ctx.strokeStyle = rgba(pal.muted, 0.6); ctx.strokeRect(L, T0, Wd, Ht);
    ctx.beginPath();
    for (let i = 0; i <= 120; i += 1) {
      const mm = 0.2 + (i / 120) * 1.23; const x = L + ((mm - 0.2) / 1.24) * Wd; const y = T0 + Ht - (whiteDwarfRadiusKm(mm) / 16000) * Ht;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(pal.accent, 1); ctx.lineWidth = 2; ctx.stroke();
    const mx = L + ((m - 0.2) / 1.24) * Wd; const my = T0 + Ht - (rk / 16000) * Ht;
    glow(ctx, mx, my, 16, pal.warm, 0.9);
    label(f, 'radius', L - 4, T0 + 10, 'right', 0.7); label(f, 'mass →', L + Wd, T0 + Ht + 16, 'right', 0.7);
  },
  readout: (p) => {
    const rk = whiteDwarfRadiusKm(p.mass ?? 0.6);
    return [`Radius ≈ ${Math.round(rk).toLocaleString()} km (${(rk / 6371).toFixed(2)}× Earth's), so a Sun-like mass packed into an Earth-sized ball.`];
  },
};

// ---------------------------------------------------------------- remnant
const remnantControls = (slug: string): Control[] =>
  slug === 'planetary-nebula'
    ? [ctl('speed', 'Expansion speed', 10, 50, 1, 25, (v) => `${v} km/s`), ctl('years', 'Years since the shell was shed', 0, 20_000, 100, 8_000, (v) => `${v.toLocaleString()} yr`)]
    : [ctl('speed', 'Expansion speed', 1000, 10_000, 100, 1500, (v) => `${v.toLocaleString()} km/s`), ctl('years', 'Years since the explosion', 0, 2000, 10, 400, (v) => `${v.toLocaleString()} yr`)];
const remnant: ModeDef = {
  caption: 'Free expansion at constant speed, which overestimates real remnants: they slow down as they sweep up gas.',
  controls: remnantControls,
  draw: (f, p, st, slug) => {
    const { ctx, w, h, t, pal } = f;
    const s = getState(st, () => { const r = mulberry32(11); return { pts: Array.from({ length: 900 }, () => { const z = r() * 2 - 1; const a = r() * TAU; const q = Math.sqrt(1 - z * z); return { x: q * Math.cos(a), y: q * Math.sin(a), k: 0.82 + r() * 0.18, ph: r() * TAU }; }) }; });
    const pn = slug === 'planetary-nebula';
    const rMax = pn ? remnantRadiusLy(50, 20_000) : remnantRadiusLy(10_000, 2000);
    const rLy = remnantRadiusLy(p.speed ?? 1500, p.years ?? 400);
    const R = (rLy / rMax) * Math.min(w, h) * 0.44;
    const cx = w / 2; const cy = h / 2;
    glow(ctx, cx, cy, 14, pal.text, 0.9);
    for (const q of s.pts) {
      const sw = 1 + 0.02 * Math.sin(t * 0.7 + q.ph);
      ctx.fillStyle = rgba(q.k > 0.93 ? pal.warm : pal.accent, 0.6);
      ctx.fillRect(cx + q.x * R * q.k * sw, cy + q.y * R * q.k * sw, 1.8, 1.8);
    }
    ctx.strokeStyle = rgba(pal.muted, 0.5); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(cx, cy, Math.min(w, h) * 0.44, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    label(f, `scale ring = ${rMax >= 10 ? Math.round(rMax) : rMax.toFixed(1)} light-years`, cx, h - 12, 'center', 0.7);
  },
  readout: (p, slug) => {
    const r = remnantRadiusLy(p.speed ?? 1500, p.years ?? 400);
    return [`Radius ≈ ${r >= 1 ? r.toFixed(1) : r.toFixed(2)} light-years (${(2 * r).toFixed(r < 1 ? 2 : 1)} across).`, slug === 'planetary-nebula' ? 'Typical planetary-nebula shells expand at roughly 20–30 km/s.' : 'Compare: the Crab Nebula is about 10 light-years across, almost a thousand years after its explosion.'];
  },
};

// ---------------------------------------------------------------- onion
const LAYERS: { name: string; r: number; c: string }[] = [
  { name: 'Hydrogen', r: 1, c: 'hsl(210 70% 55%)' }, { name: 'Helium', r: 0.8, c: 'hsl(190 60% 55%)' },
  { name: 'Carbon', r: 0.62, c: 'hsl(140 45% 45%)' }, { name: 'Oxygen', r: 0.48, c: 'hsl(50 70% 55%)' },
  { name: 'Neon', r: 0.36, c: 'hsl(25 75% 55%)' }, { name: 'Silicon / sulphur', r: 0.26, c: 'hsl(5 70% 55%)' },
  { name: 'Iron core', r: 0.16, c: 'hsl(0 0% 80%)' },
];
const onion: ModeDef = {
  caption: 'Schematic and not to scale: the shells of a massive star just before it explodes. Each layer fuses the ash of the one above.',
  controls: () => [ctl('collapse', 'Core collapse', 0, 1, 0.005, 0, pct)],
  draw: (f, p) => {
    const { ctx, w, h, pal } = f;
    const c = p.collapse ?? 0; const cx = w * 0.4; const cy = h / 2; const R = Math.min(w * 0.36, h * 0.46);
    const fall = 1 - 0.35 * c;
    LAYERS.forEach((l, i) => {
      const r = R * l.r * (i === LAYERS.length - 1 ? 1 - 0.85 * c : fall);
      ctx.fillStyle = l.c; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (c > 0.93) {
      const k = (c - 0.93) / 0.07;
      ctx.strokeStyle = rgba(pal.warm, 1 - k * 0.5); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R * 1.4 * k + 6, 0, TAU); ctx.stroke();
      glow(ctx, cx, cy, R * 1.6 * k + 20, pal.text, 0.7 * k);
    }
    LAYERS.forEach((l, i) => {
      const y = h * 0.2 + i * 26;
      ctx.fillStyle = l.c; ctx.fillRect(w * 0.74, y - 9, 12, 12); label(f, l.name, w * 0.74 + 20, y + 1, 'left');
    });
  },
  readout: (p) => {
    const c = p.collapse ?? 0;
    return [c < 0.05 ? 'Fusion has built an iron core. Fusing iron does not release energy, so the core cannot hold itself up.' : c < 0.93 ? 'The iron core collapses in a fraction of a second while the outer layers fall inward.' : 'The collapse rebounds: a shock wave blasts the star apart in a supernova.'];
  },
};

// ---------------------------------------------------------------- accretion
const accretion: ModeDef = {
  caption: 'Schematic: gas orbits faster close in (period ∝ r^1.5). The side moving toward us looks brighter (relativistic beaming).',
  controls: () => [ctl('tilt', 'Viewing angle (0° = face-on)', 10, 80, 1, 65, (v) => `${v}°`)],
  draw: (f, p, st, slug) => {
    const { ctx, w, h, pal, dt } = f;
    const s = getState(st, () => { const r = mulberry32(21); return { ps: Array.from({ length: 650 }, () => ({ r: 0.2 + r() ** 1.4 * 0.8, th: r() * TAU, sz: 0.8 + r() * 1.4 })) }; });
    const tilt = ((p.tilt ?? 65) * Math.PI) / 180;
    const R = Math.min(w, h) * 0.46; const cx = w / 2; const cy = h / 2;
    const bh = slug !== 'type-ia-supernova';
    const draw = (front: boolean): void => {
      for (const q of s.ps) {
        const sy = Math.sin(q.th) * Math.cos(tilt);
        if ((sy >= 0) !== front) continue;
        const rr = q.r * R;
        const beam = clamp(1 + 0.9 * Math.cos(q.th) * Math.sin(tilt) * Math.sqrt(0.2 / q.r), 0.15, 2.2);
        const c = mix(pal.text, pal.warm, clamp((q.r - 0.2) / 0.8, 0, 1));
        ctx.fillStyle = rgba(c, clamp(0.35 * beam, 0.05, 0.95));
        ctx.fillRect(cx + Math.cos(q.th) * rr, cy + sy * rr, q.sz, q.sz);
      }
    };
    for (const q of s.ps) q.th += dt * 1.6 * q.r ** -1.5 * 0.35;
    draw(false);
    if (bh) {
      glow(ctx, cx, cy, R * 0.28, pal.warm, 0.5);
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.12, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(pal.warm, 0.9); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 0.125, 0, TAU); ctx.stroke();
    } else { glow(ctx, cx, cy, R * 0.25, pal.text, 0.9); ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(cx, cy, R * 0.05, 0, TAU); ctx.fill(); }
    draw(true);
    label(f, bh ? 'event horizon (dark disc)' : 'white dwarf pulling gas from a companion', cx, h - 12, 'center', 0.7);
  },
  readout: (_p, slug) => [slug === 'type-ia-supernova' ? 'A white dwarf that gains mass from its companion can approach the Chandrasekhar limit and explode.' : 'Friction in the disk heats the gas to millions of degrees, so it glows brightly in X-rays.'],
};

// ---------------------------------------------------------------- spin
const spin: ModeDef = {
  caption: 'Schematic. A shrinking spinning object spins faster because its angular momentum is conserved (L ∝ r²ω).',
  controls: () => [ctl('size', 'Radius', 0.15, 1, 0.005, 1, pct)],
  draw: (f, p, st) => {
    const { ctx, w, h, pal, dt } = f;
    const s = getState(st, () => ({ ang: 0, ring: Array.from({ length: 90 }, (_, i) => ({ a: (i / 90) * TAU, k: 0.6 + (i % 5) * 0.1 })) }));
    const size = p.size ?? 1; s.ang += (dt * 0.8) / (size * size);
    const cx = w / 2; const cy = h / 2; const R = Math.min(w, h) * 0.42 * size;
    glow(ctx, cx, cy, R * 1.3, pal.warm, 0.35);
    ctx.fillStyle = rgba(pal.warm, 0.5); ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, TAU); ctx.fill();
    for (const q of s.ring) { const a = q.a + s.ang; ctx.fillStyle = rgba(pal.text, 0.8); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * q.k, cy + Math.sin(a) * R * q.k, 2, 0, TAU); ctx.fill(); }
  },
  readout: (p) => [`Radius ${pct(p.size ?? 1)} → it spins ${(1 / (p.size ?? 1) ** 2).toFixed(1)}× faster. A star squeezed to about 20 km would spin enormously faster: that is how pulsars get their rapid spin.`],
};

// ---------------------------------------------------------------- compact
const compact: ModeDef = {
  caption: 'True sizes: an Earth, a typical white dwarf (0.6 M☉) and a neutron star (about 1.4 M☉). Zoom the scale to find the neutron star.',
  controls: () => [ctl('span', 'Width of the view', 1, 5, 0.01, 4.3, (v) => `${(10 ** v).toLocaleString(undefined, { maximumSignificantDigits: 3 })} km`)],
  draw: (f, p) => {
    const { ctx, w, h, pal } = f;
    const pxPerKm = w / 10 ** (p.span ?? 4.3); const cy = h * 0.5;
    const items: [string, number, RGB][] = [['Earth', 12_742, pal.accent], ['White dwarf', 2 * whiteDwarfRadiusKm(0.6), pal.text], ['Neutron star', 20, pal.warm]];
    items.forEach(([name, d, c], i) => {
      const x = w * (0.2 + i * 0.3); const r = (d * pxPerKm) / 2;
      if (r < 3) { glow(ctx, x, cy, 14, c, 0.9); ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(x, cy, 2.5, 0, TAU); ctx.fill(); }
      else {
        ctx.fillStyle = rgba(c, 0.4); ctx.strokeStyle = rgba(c, 1); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
      }
      label(f, name, x, cy + Math.min(Math.max(r, 14), h * 0.4) + 18);
    });
  },
  readout: () => [
    'Earth is about 12,742 km across. A 0.6 M☉ white dwarf is roughly 17,000 km across. A neutron star is only about 20 km across.',
    'The neutron star holds more mass than the Sun in a ball the size of a city.',
  ],
}
// ---------------------------------------------------------------- pulsar
const pulsar: ModeDef = {
  caption: 'Schematic. The magnetic poles are tilted from the spin axis, so the beams sweep around like a lighthouse. We see a pulse each time one points at Earth. The on-screen spin is slowed down: real pulsars spin far faster.',
  controls: (slug) => [
    ctl('lhz', 'Spin rate', -1, 2.9, 0.01, slug === 'crab-pulsar' ? 1.48 : slug === 'magnetar' ? -0.5 : 0.7,
      (v) => `${(10 ** v).toLocaleString(undefined, { maximumSignificantDigits: 3 })} per second`),
  ],
  draw: (f, p, st) => {
    const { ctx, w, h, pal, dt } = f;
    const s = getState(st, () => ({ ang: 0, hist: Array.from({ length: 220 }, () => 0) }));
    const hz = 10 ** (p.lhz ?? 0.7);
    s.ang += dt * TAU * clamp(hz, 0.2, 1.5);
    const cx = w * 0.28; const cy = h * 0.38; const R = Math.min(w, h) * 0.07; const ex = w * 0.9;
    const len = (ex - cx) * 0.62;
    for (const a of [s.ang, s.ang + Math.PI]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, rgba(pal.warm, 0.55)); g.addColorStop(1, rgba(pal.warm, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -len * 0.12); ctx.lineTo(len, len * 0.12); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    glow(ctx, cx, cy, R * 3.4, pal.accent, 0.55);
    ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    const hit = Math.max(0, Math.cos(s.ang)) ** 24;
    if (dt > 0) { s.hist.push(hit); s.hist.shift(); }
    glow(ctx, ex, cy, 10 + 34 * hit, pal.warm, 0.3 + 0.7 * hit);
    ctx.fillStyle = rgba(pal.accent, 1); ctx.beginPath(); ctx.arc(ex, cy, 6, 0, TAU); ctx.fill();
    label(f, 'Earth', ex, cy + 26); label(f, 'neutron star', cx, cy + R + 24);
    const base = h * 0.88; const ht = h * 0.2; const x0 = w * 0.08; const x1 = w * 0.92;
    ctx.strokeStyle = rgba(pal.muted, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(x1, base); ctx.stroke();
    ctx.strokeStyle = rgba(pal.warm, 1); ctx.lineWidth = 2; ctx.beginPath();
    s.hist.forEach((v, i) => { const x = x0 + (i / (s.hist.length - 1)) * (x1 - x0); const y = base - v * ht; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
    label(f, 'signal seen from Earth', x0, base - ht - 6, 'left', 0.7);
  },
  readout: (p, slug) => {
    const hz = 10 ** (p.lhz ?? 0.7);
    const out = [`Spin: ${hz.toLocaleString(undefined, { maximumSignificantDigits: 3 })} turns per second, so one pulse every ${(1000 / hz).toLocaleString(undefined, { maximumSignificantDigits: 3 })} ms.`];
    if (slug === 'crab-pulsar') out.push('The Crab pulsar spins about 30 times a second (set the slider near 30).');
    else if (slug === 'millisecond-pulsar') out.push('Millisecond pulsars spin hundreds of times a second after a companion spins them up.');
    else if (slug === 'magnetar') out.push('Magnetars have extremely strong magnetic fields; the ones seen pulsing turn slowly, once every few seconds.');
    else out.push('Pulse timing is so steady that tiny changes reveal companions and even gravitational waves.');
    return out;
  },
};

// ---------------------------------------------------------------- inspiral
const inspiral: ModeDef = {
  caption: 'Schematic, equal masses, and drawn far slower and wider than reality. Two compact objects spiral together, the orbit shrinks and speeds up, and the ripples they send out grow stronger and faster: a "chirp".',
  controls: () => [ctl('speed', 'Playback speed', 0.3, 3, 0.05, 1, (v) => `${v.toFixed(2)}×`)],
  draw: (f, p, st, slug) => {
    const { ctx, w, h, pal, dt } = f;
    const s = getState(st, () => ({ tau: 0, phase: 0, lastRing: 0, rings: [] as { r: number; a: number }[], sig: Array.from({ length: 260 }, () => 0) }));
    const speed = p.speed ?? 1;
    s.tau += (dt * speed) / 14;
    if (s.tau > 1.2) { s.tau = 0; s.phase = 0; s.lastRing = 0; s.rings = []; }
    const merged = s.tau >= 1;
    const a0 = Math.min(w, h) * 0.24;
    const ratio = merged ? 0 : Math.max(0.1, (1 - s.tau) ** 0.25);
    const sep = a0 * ratio;
    const omega = merged ? 0 : Math.min(22, 2.2 * ratio ** -1.5);
    s.phase += dt * speed * omega;
    const cx = w / 2; const cy = h * 0.42;
    const ringNo = Math.floor(s.phase / Math.PI);
    if (ringNo > s.lastRing) { s.lastRing = ringNo; s.rings.push({ r: sep, a: Math.min(1, 0.3 * (a0 / Math.max(sep, 1)) ** 1.2) }); }
    if (merged && s.tau - 1 < dt * speed / 14 + 1e-3 && dt > 0) s.rings.push({ r: 10, a: 1 });
    s.rings = s.rings.filter((q) => (q.r += dt * 140) < Math.max(w, h) && (q.a -= dt * 0.18) > 0);
    for (const q of s.rings) { ctx.strokeStyle = rgba(pal.accent, clamp(q.a, 0, 1)); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, q.r, 0, TAU); ctx.stroke(); }
    const bh = slug !== 'gw170817';
    const col = bh ? pal.text : pal.warm;
    const bodyR = Math.min(w, h) * 0.035;
    const pts: [number, number][] = merged
      ? [[cx, cy]]
      : [[cx + (sep / 2) * Math.cos(s.phase), cy + (sep / 2) * Math.sin(s.phase)], [cx - (sep / 2) * Math.cos(s.phase), cy - (sep / 2) * Math.sin(s.phase)]];
    for (const [x, y] of pts) {
      glow(ctx, x, y, bodyR * 3, col, 0.5);
      ctx.fillStyle = bh ? '#000' : rgba(col, 1); ctx.beginPath(); ctx.arc(x, y, merged ? bodyR * 1.4 : bodyR, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95); ctx.lineWidth = 2; ctx.stroke();
    }
    const amp = merged ? Math.max(0, 1 - (s.tau - 1) * 6) : Math.min(1, (a0 / Math.max(sep, 1)) ** 1.3 * 0.25);
    if (dt > 0) { s.sig.push(amp * Math.cos(2 * s.phase)); s.sig.shift(); }
    const base = h * 0.86; const ht = h * 0.1; const x0 = w * 0.08; const x1 = w * 0.92;
    ctx.strokeStyle = rgba(pal.warm, 1); ctx.lineWidth = 2; ctx.beginPath();
    s.sig.forEach((v, i) => { const x = x0 + (i / (s.sig.length - 1)) * (x1 - x0); const y = base - v * ht; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
    label(f, 'gravitational-wave signal (strain, schematic)', x0, base - ht - 8, 'left', 0.7);
  },
  readout: (_p, slug) => {
    const out = ['The wave frequency is twice the orbital frequency, and both climb until the objects merge.'];
    if (slug === 'gw150914') out.push('GW150914: two black holes of about 30 solar masses each; the signal lasted roughly 0.2 seconds in the detectors.');
    else if (slug === 'gw170817') out.push('GW170817: two neutron stars; the signal lasted about 100 seconds, followed by light from the explosion.');
    else out.push('The orbit shrinks because the system loses energy as gravitational waves.');
    return out;
  },
};

// ---------------------------------------------------------------- interferometer
const interferometer: ModeDef = {
  caption: 'Schematic, with the stretching hugely exaggerated. A passing gravitational wave lengthens one arm while shortening the other. Laser light from the two arms is recombined, and the tiny difference changes how bright the detector is.',
  controls: () => [ctl('amp', 'Exaggeration of the stretch', 0, 1, 0.01, 0.5, pct)],
  draw: (f, p) => {
    const { ctx, w, h, t, pal } = f;
    const amp = p.amp ?? 0.5;
    const ox = w * 0.3; const oy = h * 0.62; const L = Math.min(w * 0.5, h * 0.55);
    const d = Math.sin(t * 2.2) * amp * 0.07;
    const lx = L * (1 + d); const ly = L * (1 - d);
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(pal.muted, 0.8);
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + lx, oy); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy - ly); ctx.stroke();
    ctx.fillStyle = rgba(pal.accent, 1);
    ctx.fillRect(ox + lx - 3, oy - 14, 6, 28); ctx.fillRect(ox - 14, oy - ly - 3, 28, 6);
    ctx.fillStyle = rgba(pal.text, 1); ctx.fillRect(ox - 6, oy - 6, 12, 12);
    ctx.strokeStyle = rgba(pal.warm, 0.7); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox - 70, oy); ctx.lineTo(ox, oy); ctx.stroke();
    glow(ctx, ox - 70, oy, 14, pal.warm, 0.9);
    const k = (t * 0.9) % 1; const bounce = k < 0.5 ? k * 2 : 2 - k * 2;
    glow(ctx, ox + bounce * lx, oy, 9, pal.warm, 0.95);
    glow(ctx, ox, oy - bounce * ly, 9, pal.warm, 0.95);
    const I = 0.5 * (1 - Math.cos((2 * Math.PI * (lx - ly)) / (0.04 * L)));
    ctx.strokeStyle = rgba(pal.warm, 0.4); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + 56); ctx.stroke();
    glow(ctx, ox, oy + 64, 12 + 30 * I, pal.warm, 0.25 + 0.75 * I);
    ctx.fillStyle = rgba(pal.text, 1); ctx.beginPath(); ctx.arc(ox, oy + 64, 5, 0, TAU); ctx.fill();
    label(f, 'laser', ox - 70, oy + 26); label(f, 'beam splitter', ox + 10, oy + 26, 'left', 0.7);
    label(f, 'detector', ox, oy + 96); label(f, 'mirror', ox + lx, oy - 22, 'center', 0.7);
  },
  readout: (p) => [
    `Drawn stretch: ±${((p.amp ?? 0.5) * 7).toFixed(1)}% of the arm length. The real change is unimaginably smaller.`,
    'LIGO\'s arms are 4 km long. A strain of about 10⁻²¹ (like GW150914) changes an arm by roughly 4×10⁻¹⁸ m, hundreds of times smaller than a proton.',
  ],
};

export const MODES: Record<ProcMode, ModeDef> = {
  magnitude, binary, cloud, fusion, hr, whitedwarf, remnant, onion, accretion, spin, compact, pulsar, inspiral, interferometer,
};