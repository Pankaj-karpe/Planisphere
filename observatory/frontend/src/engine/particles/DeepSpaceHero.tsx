import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { readRgbVar } from '@/design-system/tokens/colors';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { DEG, clamp } from '@/engine/core/astroMath';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';

interface Particle { x: number; y: number; z: number; size: number; style: string }
interface Marker { slug: string; name: string; x: number; y: number; r: number }
interface Hover { slug: string; name: string; x: number; y: number }

// Illustrative layout inspired by the Andromeda system, not a real map.
const MARKERS: Marker[] = [
  { slug: 'm31', name: 'M31 · Andromeda Galaxy', x: 0, y: 0, r: 30 },
  { slug: 'm32', name: 'M32 · Compact satellite galaxy', x: 0.3, y: -0.16, r: 15 },
  { slug: 'm110', name: 'M110 · Elliptical satellite galaxy', x: -0.78, y: 0.2, r: 15 },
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

function particleCount(quality: string): number {
  if (quality === 'low') return 1400;
  if (quality === 'medium') return 2600;
  if (quality === 'high') return 4200;
  return window.innerWidth < 768 ? 1800 : 3200;
}

/** Cursor-reactive deep-space scene: tilted spiral galaxy, satellites, clusters and parallax stars. */
export function DeepSpaceHero({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const navigate = useNavigate();
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const theme = useSettingsStore((s) => s.theme);
  const [hover, setHover] = useState<Hover | null>(null);

  useEffect(() => {
    const canvasEl = ref.current;
    const context = canvasEl?.getContext('2d');
    if (!canvasEl || !context) return undefined;
    const canvas: HTMLCanvasElement = canvasEl;
    const ctx: CanvasRenderingContext2D = context;
    const reduce = shouldReduceMotion(motion);
    const night = theme === 'night';
    const [ar, ag, ab] = readRgbVar('--c-accent');
    const [wr, wg, wb] = readRgbVar('--c-accent-warm');

    const tint = (r: number, g: number, b: number): string => {
      if (!night) return `${Math.round(r)},${Math.round(g)},${Math.round(b)}`;
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      return `${Math.round(l)},${Math.round(l * 0.16)},${Math.round(l * 0.1)}`;
    };

    const rand = mulberry32(7);
    const gauss = (): number => rand() + rand() + rand() + rand() - 2;
    const particles: Particle[] = [];
    const total = particleCount(quality);
    for (let i = 0; i < total; i += 1) {
      let x: number;
      let y: number;
      let z: number;
      let r: number;
      if (i % 5 === 0) {
        // central bulge: a puffy 3D blob
        r = Math.abs(gauss()) * 0.12;
        const a = rand() * Math.PI * 2;
        x = r * Math.cos(a);
        y = r * Math.sin(a);
        z = gauss() * 0.1;
      } else {
        // two spiral arms
        r = 0.1 + rand() ** 0.9 * 0.9;
        const theta = (i % 2) * Math.PI + r * 5.2 + gauss() * 0.3 * (0.4 + r);
        x = r * Math.cos(theta);
        y = r * Math.sin(theta);
        z = gauss() * 0.012;
      }
      const warm = clamp(1 - r * 1.6, 0, 1);
      const rr = 150 + 105 * warm;
      const gg = 185 + 40 * warm;
      const bb = 255 - 75 * warm;
      const alpha = clamp(0.2 + 0.55 * (1 - r) + rand() * 0.2, 0.1, 0.9);
      particles.push({ x, y, z, size: 0.6 + rand() * 1.2, style: `rgba(${tint(rr, gg, bb)},${alpha.toFixed(2)})` });
    }
    const far = Array.from({ length: quality === 'low' ? 80 : 220 }, () => ({
      x: rand(), y: rand(), s: 0.4 + rand() * 1.0, a: 0.25 + rand() * 0.6, d: 0.2 + rand() * 0.5,
    }));
    const near = Array.from({ length: 7 }, () => ({ x: rand(), y: rand(), s: 1.6 + rand() * 1.8 }));
    const clusters = Array.from({ length: 9 }, () => ({ x: gauss() * 0.14, y: gauss() * 0.08 }));

    let w = 0;
    let h = 0;
    let raf = 0;
    let spin = 0;
    let tx = 0;
    let ty = 0;
    let pmx = 0;
    let pmy = 0;
    let px = -999;
    let py = -999;
    let last = 0;
    let hoverSlug: string | null = null;

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) draw(0);
    };

    function draw(t: number): void {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const k = reduce ? 1 : 1 - 0.0005 ** dt;
      pmx += (tx - pmx) * k;
      pmy += (ty - pmy) * k;
      if (!reduce) spin += dt * 0.02;

      const incl = (78 + pmy * 7) * DEG;
      const pa = (-32 + pmx * 9) * DEG;
      const cosI = Math.cos(incl);
      const sinI = Math.sin(incl);
      const cosP = Math.cos(pa);
      const sinP = Math.sin(pa);
      const cosS = Math.cos(spin);
      const sinS = Math.sin(spin);
      const wide = w >= 768;
      const R = Math.min(w * (wide ? 0.46 : 0.8), h * 1.25);
      const cx = (wide ? w * 0.66 : w * 0.5) - pmx * 24;
      const cy = h * 0.5 - pmy * 14;
      const place = (x: number, y: number, z: number): [number, number] => {
        const yt = y * cosI - z * sinI;
        return [cx + (x * cosP - yt * sinP) * R, cy + (x * sinP + yt * cosP) * R];
      };

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      for (const s of far) {
        ctx.globalAlpha = s.a;
        ctx.fillStyle = `rgb(${tint(220, 230, 255)})`;
        ctx.fillRect(s.x * w - pmx * 8 * s.d, s.y * h - pmy * 6 * s.d, s.s, s.s);
      }
      ctx.globalAlpha = 1;

      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.15);
      halo.addColorStop(0, `rgba(${tint(ar, ag, ab)},0.16)`);
      halo.addColorStop(1, `rgba(${tint(ar, ag, ab)},0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(pa);
      ctx.scale(1, Math.max(0.16, Math.abs(cosI) * 0.9 + 0.1));
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.45);
      core.addColorStop(0, `rgba(${tint(wr, wg, wb)},0.55)`);
      core.addColorStop(0.4, `rgba(${tint(255, 214, 160)},0.14)`);
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const p of particles) {
        const xr = p.x * cosS - p.y * sinS;
        const yr = p.x * sinS + p.y * cosS;
        const [sx, sy] = place(xr, yr, p.z);
        ctx.fillStyle = p.style;
        ctx.fillRect(sx, sy, p.size, p.size);
      }
      ctx.fillStyle = `rgba(${tint(255, 240, 210)},0.85)`;
      for (const c of clusters) {
        const [sx, sy] = place(c.x, c.y, 0.02);
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }

      // satellites + interactive markers
      let found: Hover | null = null;
      for (const m of MARKERS) {
        const [sx, sy] = place(m.x, m.y, 0);
        if (m.slug !== 'm31') {
          const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, m.r * 1.3);
          g.addColorStop(0, `rgba(${tint(255, 226, 180)},0.55)`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, m.r * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        const near1 = Math.hypot(px - sx, py - sy) < m.r + 8;
        if (near1) found = { slug: m.slug, name: m.name, x: sx, y: sy };
        ctx.strokeStyle = `rgba(${tint(ar, ag, ab)},${near1 ? 0.95 : 0.35})`;
        ctx.lineWidth = near1 ? 1.6 : 1;
        ctx.beginPath();
        ctx.arc(sx, sy, m.r + (near1 ? 4 : 0), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      for (const s of near) {
        const sx = s.x * w - pmx * 38;
        const sy = s.y * h - pmy * 30;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.s * 6);
        g.addColorStop(0, `rgba(${tint(255, 255, 255)},0.9)`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, s.s * 6, 0, Math.PI * 2);
        ctx.fill();
      }

      const slug = found ? found.slug : null;
      canvas.style.cursor = slug ? 'pointer' : 'default';
      if (slug !== hoverSlug) {
        hoverSlug = slug;
        setHover(found);
      }
    }

    const loop = (t: number): void => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      px = e.clientX - rect.left;
      py = e.clientY - rect.top;
      tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
      if (reduce) draw(0);
    };
    const onClick = (): void => {
      if (hoverSlug) navigate(`/objects/${hoverSlug}`);
    };
    const onVisibility = (): void => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop);
    };

    resize();
    if (reduce) draw(0);
    else raf = requestAnimationFrame(loop);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [quality, motion, theme, navigate]);

  return (
    <div className={cn('absolute inset-0', className)}>
      <canvas ref={ref} aria-hidden className="h-full w-full" />
      {hover && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[160%] whitespace-nowrap rounded-lg border border-line/60 bg-surface/85 px-3 py-1.5 text-xs backdrop-blur-md"
          style={{ left: hover.x, top: hover.y }}
        >
          {hover.name}
          <span className="ml-2 text-muted">click to open</span>
        </div>
      )}
      <nav aria-label="Featured deep-sky objects" className="sr-only">
        {MARKERS.map((m) => (
          <Link key={m.slug} to={`/objects/${m.slug}`}>{m.name}</Link>
        ))}
      </nav>
    </div>
  );
}