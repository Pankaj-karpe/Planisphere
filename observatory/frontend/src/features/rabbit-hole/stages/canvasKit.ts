import { useEffect, useRef, type RefObject } from 'react';
import { readRgbVar } from '@/design-system/tokens/colors';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { useSettingsStore } from '@/state/settingsStore';

export type RGB = readonly [number, number, number];
export interface Palette { text: RGB; accent: RGB; warm: RGB; muted: RGB; success: RGB; warning: RGB; danger: RGB }
export interface Pointer { x: number; y: number; inside: boolean }
export interface Frame {
  ctx: CanvasRenderingContext2D; w: number; h: number; t: number; dt: number; pal: Palette; pointer: Pointer;
}

export const TAU = Math.PI * 2;
export const rgba = (c: RGB, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function readPalette(): Palette {
  return {
    text: readRgbVar('--c-text'), accent: readRgbVar('--c-accent'), warm: readRgbVar('--c-accent-warm'),
    muted: readRgbVar('--c-muted'), success: readRgbVar('--c-success'), warning: readRgbVar('--c-warning'),
    danger: readRgbVar('--c-danger'),
  };
}

/**
 * Shared canvas harness: sizing, pixel ratio, pointer tracking, a paused loop when the tab is hidden,
 * and a single still frame when the user prefers reduced motion.
 */
export function useCanvasLoop(draw: (f: Frame) => void): { ref: RefObject<HTMLCanvasElement> } {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const motion = useSettingsStore((s) => s.motion);
  const reduced = shouldReduceMotion(motion);
  const repaint = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvasEl = ref.current;
    const context = canvasEl?.getContext('2d');
    if (!canvasEl || !context) return undefined;
    const el: HTMLCanvasElement = canvasEl;
    const g: CanvasRenderingContext2D = context;
    let w = 0;
    let h = 0;
    let raf = 0;
    let clock = reduced ? 6 : 0;
    let last = performance.now();
    let palTheme = useSettingsStore.getState().theme;
    let pal = readPalette();
    const pointer: Pointer = { x: 0, y: 0, inside: false };

    function paint(dt: number): void {
      if (w < 2 || h < 2) return;
      const theme = useSettingsStore.getState().theme;
      if (theme !== palTheme) { palTheme = theme; pal = readPalette(); }
      g.clearRect(0, 0, w, h);
      drawRef.current({ ctx: g, w, h, t: clock, dt, pal, pointer });
    }
    function resize(): void {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.max(1, Math.round(w * dpr));
      el.height = Math.max(1, Math.round(h * dpr));
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(0);
    }
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      paint(dt);
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.inside = true;
      if (reduced) paint(0);
    };
    const onLeave = (): void => { pointer.inside = false; if (reduced) paint(0); };
    const onVisibility = (): void => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };

    repaint.current = () => paint(0);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    if (!reduced) raf = requestAnimationFrame(loop);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      repaint.current = () => undefined;
    };
  }, [reduced]);

  // Static (reduced-motion) frames must redraw when sliders or the theme change.
  useEffect(() => {
    if (reduced) queueMicrotask(() => repaint.current());
  });

  return { ref };
}