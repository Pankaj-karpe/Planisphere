/** Animation timings in seconds, for JS-driven motion (camera fly-to, etc.). */
export const DURATION = { fast: 0.15, base: 0.3, slow: 0.8, cameraFly: 1.6 } as const;

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/** `setting` is the value from Settings: 'system' | 'reduce' | 'full'. */
export function shouldReduceMotion(setting: string): boolean {
  if (setting === 'reduce') return true;
  if (setting === 'full') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}