import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { signOut } from '@/features/auth/logout';
import {
  addEquipment, createLog, fetchEquipment, fetchLog, fetchLogs, fetchProfile, removeEquipment, removeLog, updateLog,
} from '@/features/notebook/api';
import type { EquipmentKind, NewLog } from '@/features/notebook/types';
import { ApiError } from '@/services/apiClient';
import { getValidToken, isSignedIn, useAuthStore } from '@/state/authStore';

function token(): string {
  const t = getValidToken();
  if (!t) throw new ApiError(401, 'unauthorized', 'Please sign in again.', null);
  return t;
}
async function guard<T>(run: (t: string) => Promise<T>): Promise<T> {
  try {
    return await run(token());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) signOut();
    throw error;
  }
}
const useSignedIn = (): boolean => useAuthStore((s) => isSignedIn(s));

export function useLogs() {
  const on = useSignedIn();
  return useInfiniteQuery({
    queryKey: ['nb', 'logs'], enabled: on, initialPageParam: 0, retry: false,
    queryFn: ({ pageParam, signal }) => guard((t) => fetchLogs(pageParam, t, signal)),
    getNextPageParam: (last) => (last.offset + last.items.length < last.total && last.items.length > 0 ? last.offset + last.items.length : undefined),
  });
}
export function useLog(id: number) {
  const on = useSignedIn();
  return useQuery({ queryKey: ['nb', 'log', id], enabled: on && Number.isInteger(id) && id > 0, retry: false, queryFn: ({ signal }) => guard((t) => fetchLog(id, t, signal)) });
}
export function useProfile() {
  const on = useSignedIn();
  return useQuery({ queryKey: ['nb', 'profile'], enabled: on, retry: false, staleTime: 30_000, queryFn: ({ signal }) => guard((t) => fetchProfile(t, signal)) });
}
export function useEquipment() {
  const on = useSignedIn();
  return useQuery({ queryKey: ['nb', 'equipment'], enabled: on, retry: false, staleTime: 60_000, queryFn: ({ signal }) => guard((t) => fetchEquipment(t, signal)) });
}

export function useNotebookMutations() {
  const client = useQueryClient();
  const refresh = (): Promise<void> => client.invalidateQueries({ queryKey: ['nb'] });
  return {
    create: useMutation({ mutationFn: (body: NewLog) => guard((t) => createLog(body, t)), onSuccess: refresh }),
    update: useMutation({
      mutationFn: (v: { id: number; notes: string; seeing: number | null; equipment_id: number | null }) =>
        guard((t) => updateLog(v.id, { notes: v.notes, seeing: v.seeing, equipment_id: v.equipment_id }, t)),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: number) => guard((t) => removeLog(id, t)), onSuccess: refresh }),
    addEquipment: useMutation({
      mutationFn: (v: { name: string; kind: EquipmentKind; aperture_mm: number | null }) => guard((t) => addEquipment(v, t)),
      onSuccess: refresh,
    }),
    removeEquipment: useMutation({ mutationFn: (id: number) => guard((t) => removeEquipment(id, t)), onSuccess: refresh }),
  };
}

export function notebookError(error: unknown): string | null {
  if (!error) return null;
  if (!(error instanceof ApiError)) return 'Something went wrong.';
  if (error.status === 0) return 'Could not reach the server.';
  if (error.status === 401) return 'Please sign in again.';
  if (error.status === 429) return 'Too many requests. Wait a moment.';
  if (error.status === 422) return 'Some values are not valid. Check the form.';
  return error.message;
}