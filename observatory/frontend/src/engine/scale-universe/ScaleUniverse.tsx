import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import {
  MAX_LOG_SPAN, MIN_LOG_SPAN, clampLog, easeToward, focusLogSpan, formatKm, niceBar, pxPerKm, sortBySize,
  type ScaleBody,
} from '@/engine/scale-universe/scaleMath';
import { glow, rgba, TAU, useCanvasLoop, type Frame } from '@/features/rabbit-hole/stages/canvasKit';
import { StageFrame, type Control } from '@/features/rabbit-hole/stages/StageFrame';
import { useSettingsStore } from '@/state/settingsStore';

export function ScaleUniverse({ items }: { items: ScaleBody[] }) {
  const sorted = useMemo(() => sortBySize(items), [items]);
  const motion = useSettingsStore((s) => s.motion);
  const reduce = shouldReduceMotion(motion);
  const [target, setTarget] = useState(4.2);
  const [focus, setFocus] = useState<string | null>(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const cur = useRef(target);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);

  const draw = (f: Frame): void => {
    const { ctx, w, h, pal, dt } = f;
    cur.current = reduce ? targetRef.current : easeToward(cur.current, targetRef.current, dt);
    const ppk = pxPerKm(w, cur.current);
    const colors = [pal.accent, pal.warm, pal.success, pal.text] as const;
    const cy = h * 0.45;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    sorted.forEach((it, i) => {
      const x = sorted.length === 1 ? w / 2 : w * (0.14 + (0.72 * i) / (sorted.length - 1));
      const rRaw = (it.diameter_km * ppk) / 2;
      const r = Math.min(rRaw, 4000);
      const c = colors[i % colors.length] ?? pal.text;
      if (rRaw < 3) {
        glow(ctx, x, cy, 14, c, 0.9);
        ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(x, cy, 2.5, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = rgba(c, 0.3); ctx.strokeStyle = rgba(c, 1); ctx.lineWidth = 2;
        ctx.setLineDash(it.approximate ? [6, 5] : []);
        ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      }
      const ly = cy + Math.min(Math.max(r, 14), h * 0.38) + 18;
      ctx.fillStyle = rgba(pal.text, 0.95);
      ctx.fillText(`${it.approximate ? '≈ ' : ''}${it.name}`, x, ly);
      ctx.fillStyle = rgba(pal.muted, 1);
      ctx.fillText(rRaw * 2 > w ? 'bigger than the view' : formatKm(it.diameter_km), x, ly + 15);
    });
    const bar = niceBar(cur.current);
    const px = Math.max(20, Math.min(bar * ppk, w * 0.6));
    ctx.strokeStyle = rgba(pal.text, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(16, h - 22); ctx.lineTo(16 + px, h - 22); ctx.moveTo(16, h - 28); ctx.lineTo(16, h - 16); ctx.moveTo(16 + px, h - 28); ctx.lineTo(16 + px, h - 16); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = rgba(pal.text, 0.9);
    ctx.fillText(formatKm(px / ppk), 16, h - 34);
  };
  const { ref } = useCanvasLoop(draw);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      setFocus(null);
      setTarget((t) => clampLog(t + e.deltaY * 0.002));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref]);

  const onDown = (e: RPointerEvent<HTMLCanvasElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    p.x = e.clientX; p.y = e.clientY;
    setFocus(null);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch.current > 0 && d > 0) setTarget((t) => clampLog(t - Math.log10(d / pinch.current)));
        pinch.current = d;
      }
    } else {
      setTarget((t) => clampLog(t + dx * 0.01));
    }
  };
  const onUp = (e: RPointerEvent<HTMLCanvasElement>): void => {
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>): void => {
    const step = e.shiftKey ? 0.5 : 0.15;
    if (e.key === 'ArrowRight' || e.key === '-') setTarget((t) => clampLog(t + step));
    else if (e.key === 'ArrowLeft' || e.key === '+' || e.key === '=') setTarget((t) => clampLog(t - step));
    else return;
    setFocus(null);
    e.preventDefault();
  };

  const controls: Control[] = [
    { id: 'span', label: 'Width of the view (logarithmic)', min: MIN_LOG_SPAN, max: MAX_LOG_SPAN, step: 0.01, value: target, format: (v) => formatKm(10 ** v) },
  ];
  const focused = sorted.find((s) => s.slug === focus);
  const readout = [
    focused
      ? `${focused.name}: ${focused.approximate ? 'about ' : ''}${formatKm(focused.diameter_km)} across, ${focused.times_earth.toLocaleString()}× Earth's diameter.`
      : `${sorted.length} objects, all drawn at their true relative size. Zoom out to see the largest.`,
    ...(focused?.note ? [focused.note] : []),
  ];

  return (
    <StageFrame
      title="Scale of the universe"
      caption="Sizes are true relative diameters. Dashed outlines mark approximate sizes. Drag, scroll, pinch, or use the arrow keys and +/- to zoom; everything is drawn in a straight line for comparison, not at real distances."
      controls={controls}
      values={{ span: target }}
      onChange={(_id, v) => { setFocus(null); setTarget(clampLog(v)); }}
      readout={readout}
      actions={
        <div className="flex flex-wrap gap-2" role="group" aria-label="Focus on an object">
          {sorted.map((s) => (
            <Button key={s.slug} size="sm" variant={focus === s.slug ? 'primary' : 'secondary'} aria-pressed={focus === s.slug}
              onClick={() => { setFocus(s.slug); setTarget(focusLogSpan(s.diameter_km)); }}>
              {s.name}
            </Button>
          ))}
        </div>
      }
    >
      <canvas
        ref={ref} tabIndex={0} role="img"
        aria-label="Circles showing the relative sizes of Earth, Jupiter, the Sun and VY Canis Majoris. Use arrow keys to zoom."
        className="absolute inset-0 h-full w-full cursor-ew-resize touch-none outline-none"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
      />
    </StageFrame>
  );
}