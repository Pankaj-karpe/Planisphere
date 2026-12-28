import { apiGet } from '@/services/apiClient';
import type { TonightResponse } from '@/types/sky';

export const fetchTonight = (lat: number, lon: number, signal?: AbortSignal) =>
  apiGet<TonightResponse>('/sky/tonight', { query: { lat, lon }, signal });