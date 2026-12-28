import { apiGet } from '@/services/apiClient';
import type { ObjectOut } from '@/types/objects';

export const SEARCH_PATTERN = /^[A-Za-z0-9 .'-]{2,50}$/;
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const searchObjects = (q: string, limit: number, signal?: AbortSignal) =>
  apiGet<ObjectOut[]>('/objects', { query: { q, limit }, signal });

export const getObject = (slug: string, signal?: AbortSignal) =>
  apiGet<ObjectOut>(`/objects/${slug}`, { signal });