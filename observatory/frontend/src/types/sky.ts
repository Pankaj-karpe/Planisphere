// Hand-written mirror of backend app/schemas/sky.py (all times are UTC ISO strings).
// Later `npm run types:generate` will produce src/types/api.generated.ts from the
// backend's OpenAPI file, and these can be swapped for the generated ones.
import type { Label } from '@/types/api';

export type Equipment = 'naked_eye' | 'binoculars' | 'telescope';

export interface SkyTarget {
  slug: string;
  name: string;
  kind: 'planet' | 'deep_sky';
  best_time: string;
  altitude_deg: number;
  azimuth_deg: number;
  magnitude: number | null;
  equipment: Equipment;
  equipment_label: Label;
  moon_interference: boolean;
  ra_deg?: number | null; dec_deg?: number | null;
}

export interface ShowerInfo {
  slug: string;
  name: string;
  best_time: string;
  radiant_altitude_deg: number;
  estimated_per_hour: number | null;
  label: Label;
}

export interface TimelineItem {
  time: string;
  type: string;
  title: string;
}

export interface TonightResponse {
  date: string;
  location: { lat: number; lon: number };
  sunset: string | null;
  sunrise: string | null;
  dark_window: { start: string; end: string; kind: 'astronomical' | 'nautical' | 'civil' } | null;
  moon: { phase_name: string; illumination: number; rise: string | null; set: string | null };
  planets: SkyTarget[];
  deep_sky: SkyTarget[];
  meteor_showers: ShowerInfo[];
  timeline: TimelineItem[];
}