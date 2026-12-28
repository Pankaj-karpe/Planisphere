// api.ts
import { parseEvents, type SkyEvent } from '@/features/events/types';
import { apiGet } from '@/services/apiClient';

export const fetchEvents = async (lat: number, lon: number, signal?: AbortSignal): Promise<SkyEvent[]> =>
  parseEvents(await apiGet<unknown>('/events', { query: { lat, lon, days: 180, back: 3 }, signal, timeoutMs: 30_000 }));