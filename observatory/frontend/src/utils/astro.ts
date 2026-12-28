import type { Equipment } from '@/types/sky';

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  naked_eye: 'Naked eye',
  binoculars: 'Binoculars',
  telescope: 'Telescope',
};

const POINTS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const;

/** 0 = north, 90 = east. Turns an azimuth angle into a compass word. */
export function compassDirection(azimuthDeg: number): string {
  if (!Number.isFinite(azimuthDeg)) return '—';
  const normalized = ((azimuthDeg % 360) + 360) % 360;
  return POINTS[Math.round(normalized / 22.5) % 16] ?? 'N';
}