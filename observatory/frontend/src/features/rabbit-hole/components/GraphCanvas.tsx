import { useCallback, useEffect, useRef } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { readRgbVar } from '@/design-system/tokens/colors';
import type { NodeState } from '@/features/rabbit-hole/graphHelpers';
import type { GraphEdge, GraphNode } from '@/features/rabbit-hole/types';
import { useGraphLayout } from '@/features/rabbit-hole/useGraphLayout';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';
import type { LayoutMode } from '@/workers/graphLayout.types';

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  states: ReadonlyMap<string, NodeState>;
  mode: LayoutMode;
  selected: string | null;
  highlight?: ReadonlySet<string>;
  onSelect: (slug: string | null) => void;
  onOpen: (slug: string) => void;
  className?: string;
}

type RGB = readonly [number, number, number];
const rgba = (c: RGB, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const radiusOf = (level: number): number => 7 + level * 3;
const MIN_K = 0.25;
const MAX_K = 3;

export function GraphCanvas({ nodes, edges, states, mode, selected, highlight, onSelect, onOpen, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const dirty = useRef(true);
  const markDirty = useCallback(() => { dirty.current = true; }, []);
  const { posRef, settledRef, pin, unpin } = useGraphLayout(nodes, edges, mode, markDirty);
  const live = useRef({ nodes, edges, states, selected, highlight, onSelect, onOpen });
  live.current = { nodes, edges, states, selected, highlight, onSelect, onOpen };
  const view = useRef({ x: 0, y: 0, k: 1 });
  const fit = useRef(true);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => { fit.current = true; dirty.current = true; }, [mode, nodes]);
  useEffect(() => { dirty.current = true; }, [states, selected, highlight, theme]);

  useEffect(() => {
    const host = hostRef.current;
    const canvasEl = canvasRef.current;
    const context = canvasEl?.getContext('2d');
    const tip = tipRef.current;
    if (!host || !canvasEl || !context || !tip) return undefined;
    const canvas: HTMLCanvasElement = canvasEl;
    const ctx: CanvasRenderingContext2D = context;

    let w = 0;
    let h = 0;
    let raf = 0;
    let hover: string | null = null;
    let palTheme = '';
    let pal = { text: [255, 255, 255] as RGB, accent: [120, 150, 255] as RGB, muted: [150, 160, 190] as RGB, success: [90, 214, 160] as RGB, warm: [255, 190, 110] as RGB, bg: [5, 8, 20] as RGB };

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = host.clientWidth;
      h = host.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty.current = true;
    };

    const fitView = (): void => {
      const pos = posRef.current;
      if (!pos || pos.ids.length === 0 || w < 2) return;
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (let i = 0; i < pos.ids.length; i += 1) {
        const x = pos.xy[2 * i] ?? 0; const y = pos.xy[2 * i + 1] ?? 0;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      const pad = 70;
      const k = Math.min(1.6, Math.max(MIN_K, Math.min((w - 2 * pad) / Math.max(1, x1 - x0), (h - 2 * pad) / Math.max(1, y1 - y0))));
      view.current = { k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k };
    };

    const worldPoint = (sx: number, sy: number): [number, number] => [(sx - view.current.x) / view.current.k, (sy - view.current.y) / view.current.k];

    const nodeAt = (sx: number, sy: number): string | null => {
      const pos = posRef.current;
      if (!pos) return null;
      const [wx, wy] = worldPoint(sx, sy);
      let best: string | null = null;
      let bestD = Infinity;
      for (const n of live.current.nodes) {
        const i = pos.index.get(n.slug);
        if (i === undefined) continue;
        const dx = (pos.xy[2 * i] ?? 0) - wx;
        const dy = (pos.xy[2 * i + 1] ?? 0) - wy;
        const reach = Math.max(radiusOf(n.level), 13 / view.current.k);
        const d = Math.hypot(dx, dy);
        if (d <= reach && d < bestD) { best = n.slug; bestD = d; }
      }
      return best;
    };

    const draw = (): void => {
      const pos = posRef.current;
      const theme = useSettingsStore.getState().theme;
      if (theme !== palTheme) {
        palTheme = theme;
        pal = {
          text: readRgbVar('--c-text'), accent: readRgbVar('--c-accent'), muted: readRgbVar('--c-muted'),
          success: readRgbVar('--c-success'), warm: readRgbVar('--c-accent-warm'), bg: readRgbVar('--c-bg'),
        };
      }
      ctx.clearRect(0, 0, w, h);
      if (!pos) return;
      const { nodes: ns, edges: es, states: st, selected: sel, highlight: hl } = live.current;
      const { x: vx, y: vy, k } = view.current;
      const at = (slug: string): [number, number] | null => {
        const i = pos.index.get(slug);
        return i === undefined ? null : [(pos.xy[2 * i] ?? 0) * k + vx, (pos.xy[2 * i + 1] ?? 0) * k + vy];
      };
      const level = new Map(ns.map((n) => [n.slug, n.level] as const));
      const dim = (slug: string): number => (hl && hl.size > 0 && !hl.has(slug) ? 0.22 : 1);

      for (const e of es) {
        const a = at(e.from_slug);
        const b = at(e.to_slug);
        if (!a || !b) continue;
        const touches = sel !== null && (e.from_slug === sel || e.to_slug === sel);
        const alpha = (touches ? 0.9 : 0.32) * Math.min(dim(e.from_slug), dim(e.to_slug));
        ctx.lineWidth = touches ? 1.8 : 1;
        if (e.type === 'requires') {
          // arrow from the prerequisite (b) toward the concept that needs it (a)
          ctx.strokeStyle = rgba(pal.accent, alpha);
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.stroke();
          const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
          const r = radiusOf(level.get(e.from_slug) ?? 1) * k + 3;
          const tx = a[0] - Math.cos(ang) * r; const ty = a[1] - Math.sin(ang) * r;
          ctx.fillStyle = rgba(pal.accent, alpha);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx - Math.cos(ang - 0.4) * 7, ty - Math.sin(ang - 0.4) * 7);
          ctx.lineTo(tx - Math.cos(ang + 0.4) * 7, ty - Math.sin(ang + 0.4) * 7);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.strokeStyle = rgba(e.type === 'produces' ? pal.warm : pal.muted, alpha * 0.8);
          ctx.setLineDash([5, 5]);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      ctx.font = '12px "Inter Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const n of ns) {
        const p = at(n.slug);
        if (!p || p[0] < -40 || p[0] > w + 40 || p[1] < -40 || p[1] > h + 40) continue;
        const state = st.get(n.slug) ?? 'locked';
        const r = Math.max(5, radiusOf(n.level) * k);
        const color = state === 'completed' ? pal.success : state === 'unlocked' ? pal.accent : pal.muted;
        const a = dim(n.slug);
        ctx.globalAlpha = a;
        ctx.fillStyle = state === 'completed' ? rgba(color, 0.85) : rgba(pal.bg, 0.92);
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(color, 0.95);
        ctx.lineWidth = n.slug === sel ? 3 : 1.6;
        ctx.setLineDash(state === 'locked' ? [3, 3] : []);
        ctx.stroke();
        ctx.setLineDash([]);
        if (state === 'completed') {
          ctx.strokeStyle = rgba(pal.bg, 1); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p[0] - r * 0.4, p[1]); ctx.lineTo(p[0] - r * 0.1, p[1] + r * 0.35); ctx.lineTo(p[0] + r * 0.45, p[1] - r * 0.3); ctx.stroke();
        }
        if (n.slug === sel || n.slug === hover) {
          ctx.strokeStyle = rgba(pal.text, 0.8); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(p[0], p[1], r + 5, 0, Math.PI * 2); ctx.stroke();
        }
        if (k > 0.75 || n.slug === sel || n.slug === hover) {
          ctx.lineWidth = 3; ctx.strokeStyle = rgba(pal.bg, 0.9);
          ctx.strokeText(n.title, p[0], p[1] + r + 14);
          ctx.fillStyle = rgba(pal.text, 0.95);
          ctx.fillText(n.title, p[0], p[1] + r + 14);
        }
        ctx.globalAlpha = 1;
      }
    };

    const frame = (): void => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      if (fit.current && posRef.current) {
        fitView();
        dirty.current = true;
        if (settledRef.current) fit.current = false;
      }
      if (!dirty.current) return;
      dirty.current = false;
      draw();
    };

    // ---------- interaction ----------
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { kind: 'pan' | 'node'; id: string | null; moved: number } | null = null;
    let pinch = 0;
    const local = (e: PointerEvent | WheelEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const showTip = (slug: string | null, sx: number, sy: number): void => {
      if (!slug) { tip.style.display = 'none'; return; }
      const n = live.current.nodes.find((x) => x.slug === slug);
      if (!n) { tip.style.display = 'none'; return; }
      tip.textContent = `${n.title}\n${n.summary}`;
      tip.style.display = 'block';
      tip.style.transform = `translate(${Math.min(sx + 14, Math.max(0, w - 260))}px, ${Math.min(sy + 14, Math.max(0, h - 90))}px)`;
    };

    const onDown = (e: PointerEvent): void => {
      canvas.setPointerCapture(e.pointerId);
      const [sx, sy] = local(e);
      pointers.set(e.pointerId, { x: sx, y: sy });
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        pinch = p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
        drag = null;
        return;
      }
      const id = nodeAt(sx, sy);
      drag = { kind: id ? 'node' : 'pan', id, moved: 0 };
      fit.current = false;
    };
    const onMove = (e: PointerEvent): void => {
      const [sx, sy] = local(e);
      const p = pointers.get(e.pointerId);
      if (!p) {
        const id = nodeAt(sx, sy);
        if (id !== hover) { hover = id; dirty.current = true; }
        canvas.style.cursor = id ? 'pointer' : 'grab';
        showTip(id, sx, sy);
        return;
      }
      const dx = sx - p.x; const dy = sy - p.y;
      p.x = sx; p.y = sy;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch > 0 && d > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
          pinch = d;
        }
        return;
      }
      if (!drag) return;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.kind === 'node' && drag.id && drag.moved > 4) {
        const [wx, wy] = worldPoint(sx, sy);
        pin(drag.id, wx, wy);
        showTip(null, 0, 0);
      } else if (drag.kind === 'pan') {
        view.current.x += dx; view.current.y += dy;
        dirty.current = true;
        showTip(null, 0, 0);
      }
    };
    const onUp = (e: PointerEvent): void => {
      pointers.delete(e.pointerId);
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      pinch = 0;
      if (drag && drag.moved <= 4 && pointers.size === 0) {
        live.current.onSelect(drag.kind === 'node' ? drag.id : null);
      }
      if (pointers.size === 0) drag = null;
    };
    function zoomAt(sx: number, sy: number, factor: number): void {
      const v = view.current;
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor));
      v.x = sx - ((sx - v.x) / v.k) * k;
      v.y = sy - ((sy - v.y) / v.k) * k;
      v.k = k;
      fit.current = false;
      dirty.current = true;
    }
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const [sx, sy] = local(e);
      zoomAt(sx, sy, Math.exp(-e.deltaY * 0.0012));
    };
    const onDouble = (e: MouseEvent): void => {
      const r = canvas.getBoundingClientRect();
      const id = nodeAt(e.clientX - r.left, e.clientY - r.top);
      if (id) live.current.onOpen(id);
    };
    const onLeave = (): void => { hover = null; tip.style.display = 'none'; dirty.current = true; };
    const onKey = (e: KeyboardEvent): void => {
      const v = view.current;
      if (e.key === 'ArrowLeft') v.x += 40;
      else if (e.key === 'ArrowRight') v.x -= 40;
      else if (e.key === 'ArrowUp') v.y += 40;
      else if (e.key === 'ArrowDown') v.y -= 40;
      else if (e.key === '+' || e.key === '=') zoomAt(w / 2, h / 2, 1.15);
      else if (e.key === '-') zoomAt(w / 2, h / 2, 1 / 1.15);
      else if (e.key === 'Enter' && live.current.selected) live.current.onOpen(live.current.selected);
      else return;
      fit.current = false;
      dirty.current = true;
      e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDouble);
    canvas.addEventListener('keydown', onKey);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDouble);
      canvas.removeEventListener('keydown', onKey);
    };
  }, [pin, posRef, settledRef]);

  return (
    <div ref={hostRef} className={cn('relative h-full w-full overflow-hidden', className)}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="Map of astronomy concepts and their prerequisites. Drag to pan, scroll to zoom, double-click a concept to open it. Use the List view for keyboard navigation."
        className="absolute inset-0 h-full w-full touch-none outline-none"
      />
      <div ref={tipRef} className="pointer-events-none absolute left-0 top-0 hidden max-w-[16rem] whitespace-pre-line rounded-lg border border-line/60 bg-surface/90 px-3 py-2 text-xs backdrop-blur-md" />
      <div className="absolute right-2 top-2 flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => { fit.current = true; dirty.current = true; }}>Fit view</Button>
        <Button size="sm" variant="secondary" onClick={() => unpin(null)}>Release pins</Button>
      </div>
    </div>
  );
}