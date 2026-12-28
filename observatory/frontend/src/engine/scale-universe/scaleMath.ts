export interface ScaleBody {
  slug: string; name: string; diameter_km: number; times_earth: number; approximate: boolean; note: string | null;
}

export const MIN_LOG_SPAN = 1; // 10 km across the view
export const MAX_LOG_SPAN = 10.5; // about 3 billion km

export const clampLog = (v: number): number => (Number.isFinite(v) ? Math.min(MAX_LOG_SPAN, Math.max(MIN_LOG_SPAN, v)) : MIN_LOG_SPAN);
export const pxPerKm = (widthPx: number, logSpan: number): number => widthPx / 10 ** logSpan;
/** A view width that frames one object comfortably. */
export const focusLogSpan = (diameterKm: number): number => clampLog(Math.log10(Math.max(1, diameterKm) * 2.6));
/** Smoothly moves `cur` toward `target` (frame-rate independent). */
export const easeToward = (cur: number, target: number, dt: number): number => cur + (target - cur) * (1 - Math.exp(-dt * 7));
export const sortBySize = <T extends { diameter_km: number }>(items: readonly T[]): T[] => [...items].sort((a, b) => a.diameter_km - b.diameter_km);
/** Length (km) of a round-number scale bar for the current zoom. */
export const niceBar = (logSpan: number): number => 10 ** Math.floor(logSpan - 0.3);

export function formatKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '—';
  if (km >= 1e9) return `${(km / 1e9).toPrecision(3)} billion km`;
  if (km >= 1e6) return `${(km / 1e6).toPrecision(3)} million km`;
  if (km >= 1) return `${km.toLocaleString(undefined, { maximumSignificantDigits: 4 })} km`;
  return `${(km * 1000).toPrecision(3)} m`;
}