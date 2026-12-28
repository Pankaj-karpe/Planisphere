import { useEffect, useRef } from 'react';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';

const TAU = Math.PI * 2;
type RGB = readonly [number, number, number];
interface Spot { dx: number; dy: number; rad: number; color: RGB; alpha: number }
interface PlanetDef {
  name: string; fact: string; f: number; r: number; theta0: number;
  base: RGB; bands: readonly RGB[]; spots: readonly Spot[]; ring: boolean;
}
interface PState { p: PlanetDef; x: number; y: number; r: number; sin: number; angle: number }
interface Hit { name: string; x: number; y: number; r: number }

const rgba = (c: RGB, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const orbitSpeed = (f: number): number => 0.18 * (0.22 / f) ** 1.5;

const PLANETS: readonly PlanetDef[] = [
  { name: 'Mercury', fact: 'Smallest planet. Its year lasts 88 days.', f: 0.22, r: 3.2, theta0: 0.55, base: [176, 166, 154], bands: [], spots: [], ring: false },
  { name: 'Venus', fact: 'Hottest planet, wrapped in thick cloud.', f: 0.3, r: 5.2, theta0: 0.25, base: [226, 196, 142], bands: [[240, 220, 170]], spots: [], ring: false },
  { name: 'Earth', fact: 'Home, and the only world known to host life.', f: 0.38, r: 5.6, theta0: 0.4, base: [58, 112, 196], bands: [], spots: [{ dx: -0.3, dy: -0.15, rad: 0.38, color: [74, 140, 88], alpha: 0.85 }, { dx: 0.35, dy: 0.3, rad: 0.28, color: [96, 150, 96], alpha: 0.8 }, { dx: 0.05, dy: -0.62, rad: 0.3, color: [240, 244, 250], alpha: 0.8 }], ring: false },
  { name: 'Mars', fact: 'Cold desert with the tallest volcano known.', f: 0.46, r: 4.2, theta0: 1.5, base: [190, 96, 56], bands: [], spots: [{ dx: 0, dy: -0.85, rad: 0.3, color: [245, 245, 250], alpha: 0.85 }], ring: false },
  { name: 'Jupiter', fact: 'Gas giant. Its Great Red Spot is bigger than Earth.', f: 0.56, r: 15, theta0: 0.1, base: [216, 180, 138], bands: [[185, 138, 94], [236, 214, 182], [168, 118, 80], [226, 196, 152]], spots: [{ dx: 0.3, dy: 0.3, rad: 0.16, color: [196, 84, 58], alpha: 0.9 }], ring: false },
  { name: 'Saturn', fact: 'The ringed planet, mostly hydrogen and helium.', f: 0.73, r: 12.5, theta0: 0.3, base: [226, 205, 156], bands: [[203, 178, 124], [240, 226, 189], [191, 163, 108]], spots: [], ring: true },
  { name: 'Uranus', fact: 'An ice giant tipped on its side.', f: 0.86, r: 7.5, theta0: 0.2, base: [150, 214, 226], bands: [], spots: [], ring: false },
  { name: 'Neptune', fact: 'The windiest and most distant planet.', f: 0.97, r: 7.5, theta0: 0.12, base: [58, 100, 214], bands: [], spots: [], ring: false },
];

const NEBULAE = [
  { x: 0.78, y: 0.16, r: 0.55, c: [40, 62, 120] as RGB, a: 0.16, sp: 0.05 },
  { x: 0.2, y: 0.86, r: 0.6, c: [96, 54, 30] as RGB, a: 0.12, sp: 0.04 },
  { x: 0.55, y: 0.6, r: 0.4, c: [62, 42, 84] as RGB, a: 0.08, sp: 0.07 },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, half: 'back' | 'front'): void {
  const rot = -0.22;
  const rx = r * 2.15;
  const ry = r * 0.62;
  const a0 = half === 'back' ? Math.PI : 0;
  const a1 = half === 'back' ? TAU : Math.PI;
  ctx.strokeStyle = 'rgba(222,196,146,0.55)';
  ctx.lineWidth = Math.max(1.5, r * 0.34);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, a0, a1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245,226,180,0.7)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.86, ry * 0.86, rot, a0, a1);
  ctx.stroke();
}

function drawShadow(ctx: CanvasRenderingContext2D, s: PState, cx: number, cy: number): void {
  const len = s.r * 16;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.y - cy, s.x - cx));
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -s.r * 0.8);
  ctx.lineTo(len, -s.r * 0.25);
  ctx.lineTo(len, s.r * 0.25);
  ctx.lineTo(0, s.r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlanet(ctx: CanvasRenderingContext2D, s: PState, alpha: number): void {
  const { p, x, y, r } = s;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (p.ring) drawRing(ctx, x, y, r, 'back');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = rgba(p.base, 1);
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  if (p.bands.length > 0) {
    const step = (2 * r) / (p.bands.length * 2 + 1);
    p.bands.forEach((c, i) => {
      ctx.fillStyle = rgba(c, 0.6);
      ctx.fillRect(x - r, y - r + (2 * i + 1) * step, 2 * r, step);
    });
  }
  for (const sp of p.spots) {
    ctx.fillStyle = rgba(sp.color, sp.alpha);
    ctx.beginPath();
    ctx.arc(x + sp.dx * r, y + sp.dy * r, sp.rad * r, 0, TAU);
    ctx.fill();
  }
  const lx = x + Math.cos(s.angle) * r * 0.5;
  const ly = y + Math.sin(s.angle) * r * 0.5;
  const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.7);
  g.addColorStop(0, 'rgba(255,240,215,0.35)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.05)');
  g.addColorStop(1, 'rgba(0,0,0,0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
  if (p.ring) {
    ctx.save();
    ctx.globalAlpha = alpha;
    drawRing(ctx, x, y, r, 'front');
    ctx.restore();
  }
}

/** Live, calm version of the solar-system image. Decorative: it never carries information. */
export function SpaceBackdrop({ labels, className }: { labels: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const focusRef = useRef<string | null>(null);
  const redrawRef = useRef<() => void>(() => undefined);
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;

  useEffect(() => {
    if (!labels) focusRef.current = null;
    redrawRef.current();
  }, [labels]);

  useEffect(() => {
    const canvasEl = ref.current;
    const context = canvasEl?.getContext('2d');
    if (!canvasEl || !context) return undefined;
    const canvas: HTMLCanvasElement = canvasEl;
    const ctx: CanvasRenderingContext2D = context;

    const reduce = shouldReduceMotion(motion);
    const small = window.innerWidth < 768;
    const starCount = quality === 'low' ? 90 : quality === 'high' ? 320 : small ? 120 : 220;
    const debrisCount = quality === 'low' ? 90 : quality === 'high' ? 420 : small ? 160 : 280;
    const rand = mulberry32(42);

    const stars = Array.from({ length: starCount }, () => ({
      x: rand(), y: rand(), d: 0.2 + rand() * 0.8, size: 0.4 + rand() * 1.2,
      phase: rand() * TAU, speed: 0.6 + rand() * 1.6, warm: rand() < 0.12,
    }));
    const debris = Array.from({ length: debrisCount }, () => {
      const belt = rand() < 0.55;
      return {
        f: belt ? 0.48 + rand() * 0.05 : 0.15 + rand() * 0.85,
        theta: rand() * TAU,
        lift: (rand() * 2 - 1) * (belt ? 0.5 : 1),
        size: 0.6 + rand() * 1.8,
        tone: 0.5 + rand() * 0.5,
      };
    });
    const granules = Array.from({ length: 28 }, () => ({ a: rand() * TAU, d: rand() * 0.9, s: 0.04 + rand() * 0.08 }));

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let tx = 0;
    let ty = 0;
    let ox = 0;
    let oy = 0;
    let hits: Hit[] = [];

    function draw(t: number): void {
      if (w < 2 || h < 2) return;
      const time = reduce ? 8 : t / 1000;
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      const k = reduce ? 1 : 1 - 0.003 ** dt;
      ox += (tx - ox) * k;
      oy += (ty - oy) * k;

      const S = clamp(w / 658, 0.6, 2.2);
      const sunR = clamp(Math.min(w * 0.1, h * 0.12), 34, 150);
      const cx = -sunR * 0.35 + ox * 16;
      const cy = h * 0.46 + oy * 9;
      const maxA = w * 0.97;
      const flat = 0.2 + oy * 0.015;
      const phi = -0.03 + ox * 0.012;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const at = (a: number, theta: number, lift = 0): [number, number] => {
        const ex = a * Math.cos(theta);
        const ey = a * flat * Math.sin(theta) + lift;
        return [cx + ex * cosP - ey * sinP, cy + ex * sinP + ey * cosP];
      };

      // --- deep space ---
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#05060b';
      ctx.fillRect(0, 0, w, h);
      for (const b of NEBULAE) {
        const bx = b.x * w + (reduce ? 0 : Math.sin(time * b.sp) * w * 0.04) + ox * 10;
        const by = b.y * h + (reduce ? 0 : Math.cos(time * b.sp * 1.3) * h * 0.03) + oy * 6;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, b.r * Math.max(w, h));
        g.addColorStop(0, rgba(b.c, b.a));
        g.addColorStop(1, rgba(b.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.95);
      haze.addColorStop(0, 'rgba(150,85,35,0.24)');
      haze.addColorStop(0.5, 'rgba(90,50,25,0.08)');
      haze.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const px = (((s.x * w + ox * s.d * 10) % w) + w) % w;
        const py = (((s.y * h + oy * s.d * 6) % h) + h) % h;
        const tw = reduce ? 0.8 : 0.55 + 0.45 * Math.sin(time * s.speed + s.phase);
        ctx.globalAlpha = tw * (0.25 + 0.6 * s.d);
        ctx.fillStyle = s.warm ? 'rgb(255,214,160)' : 'rgb(220,228,255)';
        ctx.beginPath();
        ctx.arc(px, py, s.size * s.d + 0.2, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // --- protoplanetary disc ---
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phi);
      ctx.scale(1, flat * 1.25);
      const disc = ctx.createRadialGradient(0, 0, 0, 0, 0, maxA * 1.05);
      disc.addColorStop(0, 'rgba(255,214,160,0.5)');
      disc.addColorStop(0.12, 'rgba(255,190,120,0.3)');
      disc.addColorStop(0.4, 'rgba(200,140,90,0.14)');
      disc.addColorStop(0.75, 'rgba(120,90,70,0.06)');
      disc.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = disc;
      ctx.fillRect(-maxA * 1.1, -maxA * 1.1, maxA * 2.2, maxA * 2.2);
      ctx.restore();
      for (let i = 0; i < 24; i += 1) {
        const a = maxA * (0.12 + i * 0.037);
        ctx.strokeStyle = `rgba(240,200,150,${(0.05 + 0.05 * Math.sin(i * 1.7 + time * 0.1)).toFixed(3)})`;
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        ctx.ellipse(cx, cy, a, a * flat, phi, 0, TAU);
        ctx.stroke();
      }

      // --- debris ---
      for (const d of debris) {
        const theta = d.theta + time * orbitSpeed(d.f) * 0.8;
        const sn = Math.sin(theta);
        const [px, py] = at(d.f * maxA, theta, d.lift * d.f * maxA * 0.1);
        const size = d.size * S * (0.8 + 0.3 * sn);
        ctx.globalAlpha = d.tone * (0.55 + 0.45 * ((sn + 1) / 2));
        ctx.fillStyle = 'rgb(178,142,104)';
        ctx.fillRect(px, py, size, size);
      }
      ctx.globalAlpha = 1;

      // --- planets ---
      const states: PState[] = PLANETS.map((p) => {
        const theta = p.theta0 + time * orbitSpeed(p.f);
        const [x, y] = at(p.f * maxA, theta);
        const sn = Math.sin(theta);
        return { p, x, y, r: p.r * S * (1 + 0.22 * sn), sin: sn, angle: Math.atan2(cy - y, cx - x) };
      });
      const back = states.filter((s) => s.sin < 0);
      const front = states.filter((s) => s.sin >= 0);
      for (const s of states) drawShadow(ctx, s, cx, cy);
      for (const s of back) drawPlanet(ctx, s, 0.8);

      // --- sun ---
      const pulse = 0.9 + 0.1 * Math.sin(time * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(cx, cy, sunR * 0.6, cx, cy, sunR * 6);
      glow.addColorStop(0, `rgba(255,190,100,${(0.55 * pulse).toFixed(3)})`);
      glow.addColorStop(0.25, 'rgba(255,140,50,0.22)');
      glow.addColorStop(0.6, 'rgba(120,60,20,0.08)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      // faint rotating beams: the subtle accretion / pulsar shimmer
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.22);
      for (const turn of [0, Math.PI]) {
        ctx.save();
        ctx.rotate(turn);
        const len = maxA * 0.6;
        const bg = ctx.createLinearGradient(0, 0, len, 0);
        bg.addColorStop(0, 'rgba(255,220,170,0.07)');
        bg.addColorStop(1, 'rgba(255,220,170,0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.06);
        ctx.lineTo(len, len * 0.06);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';

      const body = ctx.createRadialGradient(cx + sunR * 0.15, cy, 0, cx, cy, sunR);
      body.addColorStop(0, '#fffbe8');
      body.addColorStop(0.55, '#ffd37a');
      body.addColorStop(0.85, '#ff9a2e');
      body.addColorStop(1, '#d9601a');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, sunR, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, sunR, 0, TAU);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,230,0.16)';
      for (const gr of granules) {
        const a = gr.a + time * 0.02;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * gr.d * sunR, cy + Math.sin(a) * gr.d * sunR, gr.s * sunR, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      for (const s of front) drawPlanet(ctx, s, 1);

      // --- labels (optional) ---
      hits = states.map((s) => ({ name: s.p.name, x: s.x, y: s.y, r: s.r }));
      if (labelsRef.current) {
        const fs = clamp(12 * S, 11, 14);
        ctx.font = `600 ${fs}px "Inter Variable", system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        for (const s of states) {
          if (s.x < 0 || s.x > w) continue;
          ctx.fillStyle = 'rgba(243,245,248,0.9)';
          ctx.fillText(s.p.name, s.x + s.r + 6, s.y - s.r - 4);
        }
        const focus = states.find((s) => s.p.name === focusRef.current);
        if (focus) {
          ctx.strokeStyle = 'rgba(243,245,248,0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(focus.x, focus.y, focus.r + 6, 0, TAU);
          ctx.stroke();
          const fact = focus.p.fact;
          const boxW = Math.max(ctx.measureText(focus.p.name).width, ctx.measureText(fact).width) + 20;
          const boxH = fs * 2 + 22;
          const bx = clamp(focus.x - boxW / 2, 8, Math.max(8, w - boxW - 8));
          const by = focus.y - focus.r - boxH - 14 < 8 ? focus.y + focus.r + 14 : focus.y - focus.r - boxH - 14;
          ctx.fillStyle = 'rgba(7,9,14,0.86)';
          ctx.fillRect(bx, by, boxW, boxH);
          ctx.strokeStyle = 'rgba(243,245,248,0.25)';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx, by, boxW, boxH);
          ctx.fillStyle = '#F3F5F8';
          ctx.fillText(focus.p.name, bx + 10, by + fs + 2);
          ctx.fillStyle = 'rgba(243,245,248,0.75)';
          ctx.fillText(fact, bx + 10, by + fs * 2 + 10);
        }
      }

      // --- vignette ---
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.45, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    function resize(): void {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) draw(0);
    }

    const loop = (t: number): void => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent): void => {
      if (reduce) return;
      tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
    };
    const onClick = (e: MouseEvent): void => {
      if (!labelsRef.current) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let best: Hit | null = null;
      let bestD = Infinity;
      for (const hit of hits) {
        const d = Math.hypot(hit.x - x, hit.y - y);
        if (d <= hit.r + 14 && d < bestD) {
          best = hit;
          bestD = d;
        }
      }
      focusRef.current = best && best.name !== focusRef.current ? best.name : null;
      if (reduce) draw(0);
    };
    const onVisibility = (): void => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop);
    };

    redrawRef.current = () => {
      if (reduce) draw(0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (reduce) draw(0);
    else raf = requestAnimationFrame(loop);
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
      redrawRef.current = () => undefined;
    };
  }, [quality, motion]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn('absolute inset-0 h-full w-full', labels ? 'cursor-pointer' : 'pointer-events-none', className)}
    />
  );
}