import { SLUG_RE } from '@/features/rabbit-hole/types';

export interface EventVisibility {
  visible: boolean; bestTime: string | null; altitudeDeg: number | null;
  equipment: 'naked_eye' | 'binoculars' | 'telescope'; note: string;
}
export interface SkyEvent {
  id: string; kind: string; importance: 'major' | 'regular'; title: string; description: string;
  start: string; body: string | null; visibility: EventVisibility | null;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : '');
const EQUIP = ['naked_eye', 'binoculars', 'telescope'] as const;

function parseVisibility(v: unknown): EventVisibility | null {
  if (!isRec(v)) return null;
  const equip = EQUIP.find((e) => e === v.equipment) ?? 'naked_eye';
  const best = typeof v.best_time === 'string' && !Number.isNaN(Date.parse(v.best_time)) ? v.best_time : null;
  return {
    visible: v.visible === true, bestTime: best, equipment: equip, note: str(v.note, 200),
    altitudeDeg: typeof v.altitude_deg === 'number' && Number.isFinite(v.altitude_deg) ? v.altitude_deg : null,
  };
}

export function parseEvent(raw: unknown): SkyEvent | null {
  if (!isRec(raw) || typeof raw.start !== 'string' || Number.isNaN(Date.parse(raw.start))) return null;
  const id = str(raw.id, 120);
  if (!id) return null;
  return {
    id, kind: str(raw.kind, 24), start: raw.start.slice(0, 40), title: str(raw.title, 160), description: str(raw.description, 500),
    importance: raw.importance === 'major' ? 'major' : 'regular',
    body: typeof raw.body === 'string' && SLUG_RE.test(raw.body) ? raw.body : null,
    visibility: parseVisibility(raw.visibility),
  };
}

export function parseEvents(raw: unknown): SkyEvent[] {
  if (!isRec(raw) || !Array.isArray(raw.events)) throw new Error('Bad events payload');
  return raw.events.slice(0, 500).flatMap((e) => parseEvent(e) ?? []);
}