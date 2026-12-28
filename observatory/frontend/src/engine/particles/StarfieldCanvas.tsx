import { useEffect, useRef } from 'react';
import { readRgbVar } from '@/design-system/tokens/colors';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { useSettingsStore } from '@/state/settingsStore';

interface Star { x: number; y: number; size: number; phase: number; speed: number; warm: boolean }
interface Layer { depth: number; drift: number; stars: Star[] }
interface Streak { x: number; y: number; vx: number; vy: number; life: number }

const LAYER_DEFS = [
  { depth: 0.25, drift: 0.000004, share: 0.58 },
  { depth: 0.55, drift: 0.000009, share: 0.32 },
  { depth: 1.0, drift: 0.000018, share: 0.1 },
] as const;

function totalStars(quality: string): number {
  if (quality === 'low') return 110;
  if (quality === 'medium') return 260;
  if (quality === 'high') return 480;
  return window.innerWidth < 640 ? 130 : 280;
}

/** Three parallax star layers, drifting nebula and dust. Decoration only (pointer-events-none). */
export function StarfieldCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const reduce = shouldReduceMotion(motion);
    const [tr, tg, tb] = readRgbVar('--c-text');
    const [ar, ag, ab] = readRgbVar('--c-accent');
    const [wr, wg, wb] = readRgbVar('--c-accent-warm');

    const total = totalStars(quality);
    const layers: Layer[] = LAYER_DEFS.map((def) => ({
      depth: def.depth,
      drift: def.drift,
      stars: Array.from({ length: Math.round(total * def.share) }, () => ({
        x: Math.random(), y: Math.random(),
        size: (0.4 + Math.random() * 1.2) * (0.5 + def.depth * 0.7),
        phase: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 1.6,
        warm: Math.random() < 0.12,
      })),
    }));
    const dust = Array.from({ length: quality === 'low' ? 0 : 40 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.4, p: Math.random() * 6.28,
    }));
    const blobs = [
      { cx: 0.2, cy: 0.25, r: 0.55, color: [ar, ag, ab], a: 0.13, sp: 0.00005 },
      { cx: 0.8, cy: 0.7, r: 0.5, color: [wr, wg, wb], a: 0.08, sp: 0.00004 },
      { cx: 0.55, cy: 0.1, r: 0.4, color: [ar, ag, ab], a: 0.07, sp: 0.00007 },
    ].slice(0, quality === 'low' ? 1 : 3);

    let streak: Streak | null = null;
    let nextStreak = 3000 + Math.random() * 4000;
    let w = 0;
    let h = 0;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let ox = 0;
    let oy = 0;
    let last = 0;

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) draw(0);
    };

    const draw = (t: number): void => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const k = reduce ? 1 : 1 - 0.002 ** dt;
      ox += (tx - ox) * k;
      oy += (ty - oy) * k;
      ctx.clearRect(0, 0, w, h);

      const m = Math.min(w, h);
      for (const b of blobs) {
        const x = (b.cx + (reduce ? 0 : Math.sin(t * b.sp) * 0.06)) * w + ox * 18;
        const y = (b.cy + (reduce ? 0 : Math.cos(t * b.sp * 1.3) * 0.05)) * h + oy * 14;
        const g = ctx.createRadialGradient(x, y, 0, x, y, b.r * m);
        g.addColorStop(0, `rgba(${b.color[0]},${b.color[1]},${b.color[2]},${b.a})`);
        g.addColorStop(1, `rgba(${b.color[0]},${b.color[1]},${b.color[2]},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      for (const layer of layers) {
        for (const s of layer.stars) {
          const tw = reduce ? 0.8 : 0.6 + 0.4 * Math.sin(t * 0.001 * s.speed + s.phase);
          const px = ((((s.x + (reduce ? 0 : t * layer.drift)) % 1) * w + ox * layer.depth * 26) % w + w) % w;
          const py = ((s.y * h + oy * layer.depth * 26) % h + h) % h;
          ctx.globalAlpha = tw * (0.3 + 0.7 * layer.depth);
          ctx.fillStyle = s.warm ? `rgb(${wr} ${wg} ${wb})` : `rgb(${tr} ${tg} ${tb})`;
          ctx.beginPath();
          ctx.arc(px, py, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const d of dust) {
        const px = (((d.x + (reduce ? 0 : t * 0.000012)) % 1) * w + ox * 34 + w) % w;
        const py = (d.y * h + (reduce ? 0 : Math.sin(t * 0.0003 + d.p) * 8) + oy * 34 + h) % h;
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = `rgb(${wr} ${wg} ${wb})`;
        ctx.fillRect(px, py, d.s, d.s);
      }

      if (!reduce) {
        if (!streak && t > nextStreak) {
          streak = { x: Math.random() * w * 0.8, y: Math.random() * h * 0.35, vx: 9 + Math.random() * 5, vy: 3.5 + Math.random() * 2, life: 1 };
          nextStreak = t + 5000 + Math.random() * 7000;
        }
        if (streak) {
          const tail = 14;
          const grad = ctx.createLinearGradient(streak.x, streak.y, streak.x - streak.vx * tail, streak.y - streak.vy * tail);
          grad.addColorStop(0, `rgba(${tr},${tg},${tb},${streak.life})`);
          grad.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(streak.x, streak.y);
          ctx.lineTo(streak.x - streak.vx * tail, streak.y - streak.vy * tail);
          ctx.stroke();
          streak.x += streak.vx;
          streak.y += streak.vy;
          streak.life -= 0.016;
          if (streak.life <= 0 || streak.x > w + 50 || streak.y > h + 50) streak = null;
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (t: number): void => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent): void => {
      tx = (e.clientX / w - 0.5) * -2;
      ty = (e.clientY / h - 0.5) * -2;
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
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [quality, motion, theme]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}