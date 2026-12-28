import { parseStory, parseStoryPage, type Story, type StoryKind, type StoryPage } from '@/features/daily-wonder/types';
import { SLUG_RE } from '@/features/rabbit-hole/types';
import { apiGet } from '@/services/apiClient';

const checked = (slug: string): string => {
  if (!SLUG_RE.test(slug) || slug.length > 80) throw new Error('Invalid slug');
  return slug;
};

export const fetchStories = async (offset: number, kind: StoryKind | null, signal?: AbortSignal): Promise<StoryPage> =>
  parseStoryPage(await apiGet<unknown>('/stories', { query: { limit: 12, offset, kind }, signal }));

export async function fetchStory(slug: string, signal?: AbortSignal): Promise<Story> {
  const story = parseStory(await apiGet<unknown>(`/stories/${checked(slug)}`, { signal }));
  if (!story) throw new Error('Bad story payload');
  return story;
}

export async function fetchRelated(slug: string, signal?: AbortSignal): Promise<Story[]> {
  const raw = await apiGet<unknown>(`/stories/${checked(slug)}/related`, { signal });
  return (Array.isArray(raw) ? raw : []).flatMap((s) => parseStory(s) ?? []);
}