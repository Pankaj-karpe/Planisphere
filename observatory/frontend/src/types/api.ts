/** Matches backend app/core/labels.py. */
export type Label = 'approximate' | 'ai_written' | 'unvetted' | 'reviewed';

export interface HealthReady {
  status: 'ok' | 'degraded';
  checks: Record<string, 'ok' | 'unavailable'>;
}