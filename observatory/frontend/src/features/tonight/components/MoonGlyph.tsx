export function MoonGlyph({ illumination, waxing = true, size = 40 }: { illumination: number; waxing?: boolean; size?: number }) {
  const r = 18;
  const k = Math.min(1, Math.max(0, illumination));
  const rx = Math.max(0.01, r * Math.abs(1 - 2 * k));
  const sweep = k < 0.5 ? 0 : 1;
  const lit = `M 20 ${20 - r} A ${r} ${r} 0 0 1 20 ${20 + r} A ${rx} ${r} 0 0 ${sweep} 20 ${20 - r} Z`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r={r} fill="rgb(var(--c-surface-2))" stroke="rgb(var(--c-border))" />
      <path d={lit} fill="rgb(var(--c-text))" transform={waxing ? undefined : 'translate(40 0) scale(-1 1)'} />
    </svg>
  );
}