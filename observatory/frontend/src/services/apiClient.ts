import { env } from '@/utils/env';

export class ApiError extends Error {
  constructor(
    readonly status: number, // 0 = could not reach the server
    readonly code: string,
    message: string,
    readonly requestId: string | null,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  timeoutMs?: number;
  token?: string | null;
}

const SAFE_PATH = /^\/[A-Za-z0-9/_-]*$/;
const SAFE_TOKEN = /^[A-Za-z0-9._-]{10,2048}$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  if (!SAFE_PATH.test(path)) throw new Error('Invalid API path');
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) params.set(key, String(value));
  }
  const qs = params.toString();
  return `${env.apiBaseUrl}${path}${qs ? `?${qs}` : ''}`;
}

export function authHeaders(token?: string | null): Record<string, string> {
  if (!token) return {};
  if (!SAFE_TOKEN.test(token)) throw new ApiError(401, 'unauthorized', 'Please sign in again.', null);
  return { Authorization: `Bearer ${token}` };
}

export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 3600 ? Math.ceil(n) : null;
}

export async function readError(response: Response): Promise<ApiError> {
  const headerId = response.headers.get('x-request-id');
  let body: unknown = null;
  if (response.headers.get('content-type')?.includes('application/json')) {
    try {
      body = await response.json();
    } catch {
      body = null;
    }
  }
  const err = isRecord(body) && isRecord(body.error) ? body.error : null;
  const code = typeof err?.code === 'string' ? err.code.slice(0, 64) : `http_${response.status}`;
  const message = typeof err?.message === 'string' ? err.message.slice(0, 200) : 'Request failed.';
  const requestId = typeof err?.request_id === 'string' ? err.request_id.slice(0, 64) : headerId;
  return new ApiError(
    response.status,
    code,
    message,
    requestId,
    parseRetryAfter(response.headers.get('retry-after')),
  );
}

async function request<T>(
  method: 'GET' | 'POST'| 'PUT' | 'DELETE',
  path: string,
  options: RequestOptions,
  body?: unknown,
): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...authHeaders(options.token),
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, 'network_error', 'Could not reach the server.', null);
  }

  if (!response.ok) throw await readError(response);
  const requestId = response.headers.get('x-request-id');
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, 'bad_response', 'Unexpected server reply.', requestId);
  }
}

export const apiGet = <T>(path: string, options: RequestOptions = {}): Promise<T> =>
  request<T>('GET', path, options);

export const apiPost = <T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> =>
  request<T>('POST', path, options, body);

export const apiPut = <T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> =>
  request<T>('PUT', path, options, body);

export const apiDelete = <T>(path: string, options: RequestOptions = {}): Promise<T> =>
  request<T>('DELETE', path, options);