import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet } from '@/services/apiClient';
import type { HealthReady } from '@/types/api';
import { cn } from '@/utils/cn';

const DOT = { checking: 'bg-muted', online: 'bg-success', degraded: 'bg-warning', offline: 'bg-danger' };
const TEXT = {
  checking: 'Checking API…',
  online: 'API online',
  degraded: 'API degraded',
  offline: 'API offline',
};

/** Small status light in the header: proves the whole frontend -> backend path works. */
export function ApiStatus() {
  const { data, error } = useQuery({
    queryKey: ['health', 'ready'],
    queryFn: ({ signal }) => apiGet<HealthReady>('/health/ready', { signal }),
    refetchInterval: 60_000,
    retry: false,
  });

  // 503 = the API answered but Redis or the database is down.
  const state = error
    ? error instanceof ApiError && error.status === 503
      ? 'degraded'
      : 'offline'
    : data
      ? 'online'
      : 'checking';

  return (
    <span role="status" className="hidden items-center gap-2 text-xs text-muted sm:flex">
      <span aria-hidden className={cn('h-2 w-2 rounded-full', DOT[state])} />
      {TEXT[state]}
    </span>
  );
}