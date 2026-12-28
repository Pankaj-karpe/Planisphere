import { useEffect } from 'react';
import { signOut } from '@/features/auth/logout';
import { useAuthStore } from '@/state/authStore';

/** Signs the user out the moment their token expires. */
export function useSessionExpiry(): void {
  const expiresAt = useAuthStore((s) => s.expiresAt);
  useEffect(() => {
    if (expiresAt === null) return undefined;
    const delay = Math.max(0, Math.min(expiresAt * 1000 - Date.now(), 2_000_000_000));
    const id = window.setTimeout(signOut, delay);
    return () => window.clearTimeout(id);
  }, [expiresAt]);
}