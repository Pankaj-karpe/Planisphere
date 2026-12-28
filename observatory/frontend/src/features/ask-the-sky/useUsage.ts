import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { signOut } from '@/features/auth/logout';
import { parseUsage, type UsageOut } from '@/features/ask-the-sky/types';
import { ApiError, apiGet } from '@/services/apiClient';
import { getValidToken, isSignedIn, useAuthStore } from '@/state/authStore';

export function useUsage() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  const query = useQuery<UsageOut>({
    queryKey: ['agent', 'usage'],
    enabled: signedIn,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const token = getValidToken();
      if (!token) throw new ApiError(401, 'unauthorized', 'Please sign in again.', null);
      return parseUsage(await apiGet<unknown>('/agent/usage', { token, signal }));
    },
  });
  useEffect(() => {
    if (query.error instanceof ApiError && query.error.status === 401) signOut();
  }, [query.error]);
  return query;
}