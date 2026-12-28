import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { signOut } from '@/features/auth/logout';
import {
  deleteProgress, fetchConcept, fetchGraph, fetchPath, fetchProgress, fetchScale, putProgress,
} from '@/features/rabbit-hole/api';
import type { ProgressData } from '@/features/rabbit-hole/types';
import { ApiError } from '@/services/apiClient';
import { getValidToken, isSignedIn, useAuthStore } from '@/state/authStore';

export const useGraph = () =>
  useQuery({ queryKey: ['rh', 'graph'], queryFn: ({ signal }) => fetchGraph(signal), staleTime: 5 * 60_000 });
export const useConcept = (slug: string) =>
  useQuery({ queryKey: ['rh', 'concept', slug], queryFn: ({ signal }) => fetchConcept(slug, signal), staleTime: 60_000 });
export const usePath = (slug: string) =>
  useQuery({ queryKey: ['rh', 'path', slug], queryFn: ({ signal }) => fetchPath(slug, signal), staleTime: 5 * 60_000 });
export const useScale = () =>
  useQuery({ queryKey: ['rh', 'scale'], queryFn: ({ signal }) => fetchScale(signal), staleTime: 60 * 60_000 });

function requireToken(): string {
  const token = getValidToken();
  if (!token) throw new ApiError(401, 'unauthorized', 'Please sign in again.', null);
  return token;
}

export function useProgressState() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  const query = useQuery<ProgressData>({
    queryKey: ['rh', 'progress'],
    enabled: signedIn,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await fetchProgress(requireToken(), signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) signOut();
        throw error;
      }
    },
  });
  const completed = useMemo(() => new Set(signedIn ? (query.data?.completed ?? []) : []), [signedIn, query.data]);
  return { signedIn, completed, data: query.data, isLoading: signedIn && query.isPending };
}

export function useSetProgress() {
  const client = useQueryClient();
  return useMutation<ProgressData, Error, { slug: string; action: 'seen' | 'completed' | 'reset' }>({
    mutationFn: async ({ slug, action }) => {
      const token = requireToken();
      try {
        return action === 'reset' ? await deleteProgress(slug, token) : await putProgress(slug, action, token);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) signOut();
        throw error;
      }
    },
    onSuccess: (data) => client.setQueryData(['rh', 'progress'], data),
  });
}

export function progressErrorText(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.status === 409) return 'Finish the prerequisites first.';
    if (error.status === 401) return 'Please sign in again.';
    if (error.status === 429) return 'Too many requests. Wait a moment.';
    return error.message;
  }
  return 'Something went wrong.';
}