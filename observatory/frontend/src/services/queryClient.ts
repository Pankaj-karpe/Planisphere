import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/services/apiClient';

/**
 * Sky data barely changes within minutes, so we keep it fresh for 5 minutes.
 * Client errors (4xx) are our mistake or the user's, so retrying is pointless.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});