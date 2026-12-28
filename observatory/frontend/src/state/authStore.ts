import { create } from 'zustand';

const KEY = 'observatory:session';

function decodeExp(token: string): number | null {
  if (token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = (parts[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as unknown;
    const exp = (payload as { exp?: unknown } | null)?.exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

function readSaved(): { token: string; expiresAt: number } | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const token = (JSON.parse(raw) as { token?: unknown } | null)?.token;
    if (typeof token !== 'string') return null;
    const exp = decodeExp(token);
    return exp !== null && exp * 1000 > Date.now() + 5000 ? { token, expiresAt: exp } : null;
  } catch {
    return null;
  }
}

function save(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(KEY, JSON.stringify({ token }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the session just lasts until reload */
  }
}

interface AuthState {
  token: string | null;
  expiresAt: number | null; // seconds since epoch
  setToken: (token: string) => boolean;
  logout: () => void;
}

const saved = readSaved();

// The token lives in sessionStorage (cleared when the tab closes). Safety relies on the
// strict CSP and on never rendering untrusted HTML.
export const useAuthStore = create<AuthState>()((set) => ({
  token: saved?.token ?? null,
  expiresAt: saved?.expiresAt ?? null,
  setToken: (token) => {
    const exp = decodeExp(token);
    if (exp === null || exp * 1000 <= Date.now()) return false;
    save(token);
    set({ token, expiresAt: exp });
    return true;
  },
  logout: () => {
    save(null);
    set({ token: null, expiresAt: null });
  },
}));

export function isSignedIn(state: Pick<AuthState, 'token' | 'expiresAt'>): boolean {
  return state.token !== null && state.expiresAt !== null && state.expiresAt * 1000 > Date.now();
}

/** Returns a token that is still valid for at least 5 s, or signs out and returns null. */
export function getValidToken(): string | null {
  const { token, expiresAt, logout } = useAuthStore.getState();
  if (!token || expiresAt === null) return null;
  if (expiresAt * 1000 - Date.now() < 5000) {
    logout();
    return null;
  }
  return token;
}