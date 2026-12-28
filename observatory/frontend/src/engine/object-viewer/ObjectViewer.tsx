import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { clamp } from '@/engine/core/astroMath';
import { cn } from '@/utils/cn';

export interface Annotation { x: number; y: number; label: string } // fractions of the image, 0..1
type Look = 'natural' | 'mono' | 'warm' | 'cool';
const LOOKS: { id: Look; label: string; css: string }[] = [
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.1)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.8) saturate(1.6) hue-rotate(-15deg)' },
  { id: 'cool', label: 'Cool', css: 'saturate(1.3) hue-rotate(170deg)' },
];
const MIN_K = 1;
const MAX_K = 8;

interface Props { src: string; alt: string; credit?: string; annotations?: Annotation[]; fallback?: ReactNode; className?: string }

export function ObjectViewer({ src, alt, credit, annotations = [], fallback = null, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const view = useRef({ x: 0, y: 0, k: 1 });
  const dirty = useRef(true);
  const notesRef = useRef(true);
  const annRef = useRef(annotations);
  annRef.current = annotations;
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [look, setLook] = useState<Look>('natural');
  const [notes, setNotes] = useState(true);
  notesRef.current = notes;

  useEffect(() => {
    setStatus('loading');
    const img = new Image();
    img.onload = () => { imgRef.current = img; view.current = { x: 0, y: 0, k: 1 }; dirty.current = true; setStatus('ok'); };
    img.onerror = () => setStatus('error');
    img.src = src;
    return () => { img.onload = null; img.onerror = null; imgRef.current = null; };
  }, [src]);

  useEffect(() => {
    const host = hostRef.current;
    const canvasEl = canvasRef.current;
    const context = canvasEl?.getContext('2d');
    if (!host || !canvasEl || !context || status !== 'ok') return undefined;
    const canvas: HTMLCanvasElement = canvasEl;
    const ctx: CanvasRenderingContext2D = context;
    let w = 0; let h = 0; let raf = 0;

    const fit = (img: HTMLImageElement): number => Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const clampView = (img: HTMLImageElement): void => {
      const s = fit(img) * view.current.k;
      const iw = img.naturalWidth * s; const ih = img.naturalHeight * s;
      view.current.x = iw <= w ? (w - iw) / 2 : clamp(view.current.x, w - iw, 0);
      view.current.y = ih <= h ? (h - ih) / 2 : clamp(view.current.y, h - ih, 0);
    };
    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = host.clientWidth; h = host.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty.current = true;
    };
    const paint = (): void => {
      const img = imgRef.current;
      ctx.clearRect(0, 0, w, h);
      if (!img || w < 2) return;
      clampView(img);
      const s = fit(img) * view.current.k;
      const { x, y } = view.current;
      ctx.drawImage(img, x, y, img.naturalWidth * s, img.naturalHeight * s);
      if (notesRef.current) {
        ctx.font = '12px system-ui, sans-serif';
        for (const a of annRef.current) {
          const ax = x + a.x * img.naturalWidth * s; const ay = y + a.y * img.naturalHeight * s;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(ax, ay, 12, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(a.label, ax + 18, ay + 4);
          ctx.fillStyle = '#fff'; ctx.fillText(a.label, ax + 18, ay + 4);
        }
      }
    };
    const frame = (): void => { raf = requestAnimationFrame(frame); if (dirty.current && !document.hidden) { dirty.current = false; paint(); } };

    const zoomAt = (sx: number, sy: number, factor: number): void => {
      const img = imgRef.current; if (!img) return;
      const v = view.current; const k = clamp(v.k * factor, MIN_K, MAX_K);
      const ratio = k / v.k;
      v.x = sx - (sx - v.x) * ratio; v.y = sy - (sy - v.y) * ratio; v.k = k;
      dirty.current = true;
    };
    const ptrs = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const local = (e: PointerEvent | WheelEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const onDown = (e: PointerEvent): void => {
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = local(e); ptrs.set(e.pointerId, { x, y });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
    };
    const onMove = (e: PointerEvent): void => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const [x, y] = local(e); const dx = x - p.x; const dy = y - p.y; p.x = x; p.y = y;
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        if (a && b) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch); pinch = d; }
      } else { view.current.x += dx; view.current.y += dy; dirty.current = true; }
    };
    const onUp = (e: PointerEvent): void => { ptrs.delete(e.pointerId); pinch = 0; };
    const onWheel = (e: WheelEvent): void => { e.preventDefault(); const [x, y] = local(e); zoomAt(x, y, Math.exp(-e.deltaY * 0.0015)); };
    const onDbl = (): void => { view.current = { x: 0, y: 0, k: 1 }; dirty.current = true; };
    const onKey = (e: KeyboardEvent): void => {
      const v = view.current;
      if (e.key === 'ArrowLeft') v.x += 40; else if (e.key === 'ArrowRight') v.x -= 40;
      else if (e.key === 'ArrowUp') v.y += 40; else if (e.key === 'ArrowDown') v.y -= 40;
      else if (e.key === '+' || e.key === '=') zoomAt(w / 2, h / 2, 1.2);
      else if (e.key === '-') zoomAt(w / 2, h / 2, 1 / 1.2);
      else if (e.key === '0') view.current = { x: 0, y: 0, k: 1 };
      else return;
      dirty.current = true; e.preventDefault();
    };
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('dblclick', onDbl);
    canvas.addEventListener('keydown', onKey);
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('dblclick', onDbl);
      canvas.removeEventListener('keydown', onKey);
    };
  }, [status]);

  useEffect(() => { dirty.current = true; }, [notes, annotations]);

  if (status === 'error') return <>{fallback}</>;
  return (
    <figure className={cn('space-y-2', className)}>
      <div ref={hostRef} className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-line/60 bg-bg">
        <canvas
          ref={canvasRef} tabIndex={0} role="img"
          aria-label={`${alt}. Drag to pan, scroll or pinch to zoom, double-click to reset.`}
          style={{ filter: LOOKS.find((l) => l.id === look)?.css ?? 'none' }}
          className="absolute inset-0 h-full w-full cursor-grab touch-none outline-none active:cursor-grabbing"
        />
        {status === 'loading' && <p className="absolute inset-0 grid place-items-center text-sm text-muted">Loading image…</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Display look" className="flex gap-1">
          {LOOKS.map((l) => (
            <Button key={l.id} size="sm" variant={look === l.id ? 'primary' : 'secondary'} aria-pressed={look === l.id} onClick={() => setLook(l.id)}>{l.label}</Button>
          ))}
        </div>
        {annotations.length > 0 && <Button size="sm" variant={notes ? 'primary' : 'secondary'} aria-pressed={notes} onClick={() => setNotes((v) => !v)}>Labels</Button>}
        <Button size="sm" variant="ghost" onClick={() => { view.current = { x: 0, y: 0, k: 1 }; dirty.current = true; }}>Reset view</Button>
      </div>
      <figcaption className="text-xs text-muted">
        The looks above only change how this one picture is displayed. They are not real observations at other wavelengths.
        {credit && <> Image: {credit}</>}
      </figcaption>
    </figure>
  );
}