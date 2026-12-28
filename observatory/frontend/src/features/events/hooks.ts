// hooks.ts
import { useQuery } from '@tanstack/react-query';
import { fetchEvents } from '@/features/events/api';
import type { SkyEvent } from '@/features/events/types';
import type { Place } from '@/state/locationStore';

export const useEvents = (place: Place | null) =>
  useQuery({
    queryKey: ['events', place?.lat ?? null, place?.lon ?? null],
    queryFn: ({ signal }) => {
      if (!place) throw new Error('No location');
      return fetchEvents(place.lat, place.lon, signal);
    },
    enabled: place !== null,
    staleTime: 30 * 60_000,
  });

export function relativeTime(iso: string, now = Date.now()): string {
  const ms = Date.parse(iso) - now;
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  const hours = ms / 3_600_000;
  if (Math.abs(hours) < 48) return rtf.format(Math.round(hours), 'hour');
  return rtf.format(Math.round(hours / 24), 'day');
}

/** The next major event, or a major one that happened in the last 48 hours. */
export function headline(events: readonly SkyEvent[], now = Date.now()): SkyEvent | null {
  const major = events.filter((e) => e.importance === 'major');
  return major.find((e) => Date.parse(e.start) >= now - 48 * 3_600_000) ?? null;
}