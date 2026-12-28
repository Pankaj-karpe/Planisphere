const pad = (n: number): string => String(n).padStart(2, '0');

/** Value for <input type="datetime-local">, in the user's own timezone. */
export const toLocalInputValue = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The input is local time; the server wants an unambiguous UTC timestamp. */
export function localInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function validateEntry(i: { name: string; whenIso: string | null; hasPlace: boolean; notes: string; nowMs: number }): string | null {
  if (i.name.trim().length === 0) return 'Enter what you observed.';
  if (i.name.trim().length > 120) return 'The object name is too long.';
  if (!i.hasPlace) return 'Set your location first.';
  if (i.whenIso === null) return 'Enter a valid date and time.';
  const t = Date.parse(i.whenIso);
  if (t > i.nowMs + 5 * 60_000) return 'The time cannot be in the future.';
  if (t < Date.UTC(2000, 0, 1)) return 'The date must be 2000 or later.';
  if (i.notes.length > 2000) return 'Notes are limited to 2000 characters.';
  return null;
}

export const formatWhen = (iso: string): string =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));