import { apiPost } from '@/services/apiClient';

export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
}

// Password hashing is slow on purpose, so allow a longer timeout.
export const login = (email: string, password: string) =>
  apiPost<TokenResponse>('/auth/login', { email, password }, { timeoutMs: 30_000 });

export const register = (email: string, password: string) =>
  apiPost<unknown>('/auth/register', { email, password }, { timeoutMs: 30_000 });