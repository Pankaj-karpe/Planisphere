/**
 * Reads a theme color for non-CSS code (the 3D engine, canvas, charts).
 * The colors live in styles/globals.css only, so there is no second copy to
 * keep in sync, and night-vision mode works in 3D automatically.
 */
export function readRgbVar(name: `--c-${string}`): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const [r, g, b] = raw.split(/\s+/).map(Number);
  const ok = [r, g, b].every((n) => n !== undefined && Number.isFinite(n) && n >= 0 && n <= 255);
  return ok ? [r as number, g as number, b as number] : [255, 255, 255];
}