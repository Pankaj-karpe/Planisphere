import {
  parseConcept, parseGraph, parsePath, parseProgress, parseScale, parseSearch, SLUG_RE,
  type ConceptData, type GraphData, type PathData, type ProgressData, type ScaleData, type SearchHit,
} from '@/features/rabbit-hole/types';
import { apiDelete, apiGet, apiPut } from '@/services/apiClient';

function checked(slug: string): string {
  if (!SLUG_RE.test(slug) || slug.length > 80) throw new Error('Invalid slug');
  return slug;
}

export const fetchGraph = async (signal?: AbortSignal): Promise<GraphData> =>
  parseGraph(await apiGet<unknown>('/graph', { signal }));
export const fetchArc = async (signal?: AbortSignal): Promise<PathData> =>
  parsePath(await apiGet<unknown>('/graph/arc', { signal }));
export const fetchConcept = async (slug: string, signal?: AbortSignal): Promise<ConceptData> =>
  parseConcept(await apiGet<unknown>(`/graph/concepts/${checked(slug)}`, { signal }));
export const fetchPath = async (slug: string, signal?: AbortSignal): Promise<PathData> =>
  parsePath(await apiGet<unknown>(`/graph/paths/${checked(slug)}`, { signal }));
export const searchConcepts = async (q: string, limit = 8, signal?: AbortSignal): Promise<SearchHit[]> =>
  parseSearch(await apiGet<unknown>('/graph/search', { query: { q, limit }, signal }));
export const fetchScale = async (signal?: AbortSignal): Promise<ScaleData> =>
  parseScale(await apiGet<unknown>('/graph/scale', { signal }));

export const fetchProgress = async (token: string, signal?: AbortSignal): Promise<ProgressData> =>
  parseProgress(await apiGet<unknown>('/graph/progress', { token, signal }));
export const putProgress = async (slug: string, status: 'seen' | 'completed', token: string): Promise<ProgressData> =>
  parseProgress(await apiPut<unknown>(`/graph/progress/${checked(slug)}`, { status }, { token }));
export const deleteProgress = async (slug: string, token: string): Promise<ProgressData> =>
  parseProgress(await apiDelete<unknown>(`/graph/progress/${checked(slug)}`, { token }));