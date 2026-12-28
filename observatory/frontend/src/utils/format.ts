/** The API sends UTC ISO strings. We show them in the visitor's own timezone. */
export function formatClock(iso: string, hour12: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    hour: hour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12,
  }).format(date);
}

export function formatAngle(degrees: number): string {
  return Number.isFinite(degrees) ? `${degrees.toFixed(0)}°` : '—';
}

/** Magnitude: smaller (or more negative) = brighter. */
export function formatMagnitude(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : value.toFixed(1);
}