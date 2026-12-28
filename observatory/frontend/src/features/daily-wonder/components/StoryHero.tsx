import { cn } from '@/utils/cn';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A unique, theme-aware "sky" per story (no copyrighted images). Decorative only. */
export function StoryHero({ slug, className }: { slug: string; className?: string }) {
  const h = hash(slug);
  const p = (shift: number, mod = 100): number => ((h >>> shift) % mod) + 0;
  const dots = Array.from({ length: 16 }, (_, i) => {
    const x = (hash(`${slug}x${i}`) % 96) + 2;
    const y = (hash(`${slug}y${i}`) % 96) + 2;
    return `radial-gradient(1.2px 1.2px at ${x}% ${y}%, rgb(var(--c-text) / 0.85), transparent 100%)`;
  });
  const glow = [
    `radial-gradient(45% 70% at ${p(0)}% ${p(8)}%, rgb(var(--c-accent) / 0.38), transparent 70%)`,
    `radial-gradient(40% 60% at ${p(16)}% ${p(24)}%, rgb(var(--c-accent-warm) / 0.26), transparent 70%)`,
  ];
  return <div aria-hidden className={cn('h-24 w-full rounded-xl bg-surface-2', className)} style={{ backgroundImage: [...dots, ...glow].join(',') }} />;
}