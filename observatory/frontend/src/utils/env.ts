/**
 * Reads build-time settings and refuses unsafe ones. A mistyped value fails
 * immediately instead of quietly sending requests somewhere strange.
 */
function readApiBase(raw: string | undefined): string {
  const value = (raw?.trim() || '/api/v1').replace(/\/+$/, '');
  const isRelative = value.startsWith('/') && !value.startsWith('//'); // "//evil.com" is NOT relative
  const isHttps = value.startsWith('https://');
  const isLocalHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(value);
  if (!isRelative && !isHttps && !isLocalHttp) {
    throw new Error('VITE_API_BASE_URL must be a /path, an https URL, or a localhost URL.');
  }
  return value;
}

export const env = {
  apiBaseUrl: readApiBase(import.meta.env.VITE_API_BASE_URL),
  isDev: import.meta.env.DEV,
} as const;