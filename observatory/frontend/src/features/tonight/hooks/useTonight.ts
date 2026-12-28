import { useQuery } from '@tanstack/react-query';
import { fetchTonight } from '@/features/tonight/api';
import type { Place } from '@/state/locationStore';

export function useTonight(place: Place | null) {
  return useQuery({
    queryKey: ['tonight', place?.lat ?? null, place?.lon ?? null],
    queryFn: ({ signal }) => {
      if (!place) throw new Error('No location');
      return fetchTonight(place.lat, place.lon, signal);
    },
    enabled: place !== null,
  });
}