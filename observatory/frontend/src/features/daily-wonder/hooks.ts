import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { fetchRelated, fetchStories, fetchStory } from '@/features/daily-wonder/api';
import type { StoryKind } from '@/features/daily-wonder/types';

export const useStories = (kind: StoryKind | null) =>
  useInfiniteQuery({
    queryKey: ['wonder', 'list', kind],
    queryFn: ({ pageParam, signal }) => fetchStories(pageParam, kind, signal),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.offset + last.items.length < last.total && last.items.length > 0 ? last.offset + last.items.length : undefined),
    staleTime: 5 * 60_000,
  });
export const useStory = (slug: string) =>
  useQuery({ queryKey: ['wonder', 'story', slug], queryFn: ({ signal }) => fetchStory(slug, signal), staleTime: 5 * 60_000 });
export const useRelatedStories = (slug: string) =>
  useQuery({ queryKey: ['wonder', 'related', slug], queryFn: ({ signal }) => fetchRelated(slug, signal), staleTime: 10 * 60_000 });

export const KIND_LABEL = { nasa: 'NASA', esa: 'ESA', arxiv: 'arXiv preprint' } as const;
export const formatDay = (iso: string): string =>
  new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(iso));