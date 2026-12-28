import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { roundCoord, validateLatLon } from '@/utils/geo';

export type LocationSource = 'gps' | 'manual';

export interface Place {
  lat: number;
  lon: number;
  source: LocationSource;
  label: string | null;
}

function cleanLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // Strip control characters and cap the length. (React shows it as plain text.)
  const text = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
  return text || null;
}

/** Turns anything into a valid Place or null. Used for new values AND saved ones. */
export function sanitizePlace(raw: unknown): Place | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const coords = validateLatLon(r.lat, r.lon);
  if (!coords) return null;
  return {
    lat: roundCoord(coords.lat),
    lon: roundCoord(coords.lon),
    source: r.source === 'gps' ? 'gps' : 'manual',
    label: cleanLabel(r.label),
  };
}

interface LocationState {
  place: Place | null;
  /** Returns false (and changes nothing) if the coordinates are not valid. */
  setPlace: (lat: number, lon: number, source: LocationSource, label?: string) => boolean;
  clear: () => void;
}

// Privacy: the location lives only in THIS browser (localStorage) and is
// rounded to about 1 km. Settings has a "forget my location" button.
export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      place: null,
      setPlace: (lat, lon, source, label) => {
        const place = sanitizePlace({ lat, lon, source, label });
        if (!place) return false;
        set({ place });
        return true;
      },
      clear: () => set({ place: null }),
    }),
    {
      name: 'observatory:location',
      version: 1,
      partialize: (s) => ({ place: s.place }),
      merge: (persisted, current) => ({
        ...current,
        place: sanitizePlace((persisted as { place?: unknown } | null | undefined)?.place),
      }),
    },
  ),
);