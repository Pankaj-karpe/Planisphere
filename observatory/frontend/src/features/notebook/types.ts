import { SLUG_RE } from '@/features/rabbit-hole/types';

export type EquipmentKind = 'naked_eye' | 'binoculars' | 'telescope';
export const KIND_TEXT: Record<EquipmentKind, string> = { naked_eye: 'Naked eye', binoculars: 'Binoculars', telescope: 'Telescope' };
export interface Equipment { id: number; name: string; kind: EquipmentKind; apertureMm: number | null }
export interface Conditions {
  moonPhase: string | null; moonIllumination: number | null; moonAltitude: number | null; sunAltitude: number | null;
  sky: 'daylight' | 'twilight' | 'dark' | null; targetAltitude: number | null; targetAzimuth: number | null;
  targetMoonSeparation: number | null; unavailable: string | null;
}
export interface LogEntry {
  id: number; objectName: string; objectSlug: string | null; observedAt: string; lat: number; lon: number;
  equipment: { id: number; name: string; kind: EquipmentKind } | null; seeing: number | null; notes: string; conditions: Conditions;
}
export interface LogPage { items: LogEntry[]; total: number; limit: number; offset: number }
export interface Suggestion { id: string; title: string; reason: string; link: string; conceptSlug: string | null }
export interface Profile {
  total: number; distinctObjects: number; daysObserved: number; lastObservedAt: string | null;
  byEquipment: Record<string, number>; byKind: Record<string, number>; topObjects: { name: string; count: number }[];
  activity: Record<string, number>; suggestions: Suggestion[];
}
export interface NewLog {
  object_name: string; object_slug: string | null; observed_at: string; lat: number; lon: number;
  equipment_id: number | null; seeing: number | null; notes: string;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const clean = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').slice(0, max) : '');
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const KINDS: readonly string[] = ['naked_eye', 'binoculars', 'telescope'];
const asKind = (v: unknown): EquipmentKind | null => (typeof v === 'string' && KINDS.includes(v) ? (v as EquipmentKind) : null);
const slugOf = (v: unknown): string | null => (typeof v === 'string' && v.length <= 80 && SLUG_RE.test(v) ? v : null);

/** Only same-site paths built by our server are ever turned into links. */
export function safeLink(v: unknown): string {
  return typeof v === 'string' && /^\/[A-Za-z0-9/_\-?=&.]{0,120}$/.test(v) && !v.startsWith('//') ? v : '/tonight';
}

export function parseConditions(raw: unknown): Conditions {
  const c = isRec(raw) ? raw : {};
  const sky = c.sky === 'daylight' || c.sky === 'twilight' || c.sky === 'dark' ? c.sky : null;
  return {
    moonPhase: typeof c.moon_phase === 'string' ? clean(c.moon_phase, 40) : null,
    moonIllumination: numOrNull(c.moon_illumination), moonAltitude: numOrNull(c.moon_altitude_deg),
    sunAltitude: numOrNull(c.sun_altitude_deg), sky, targetAltitude: numOrNull(c.target_altitude_deg),
    targetAzimuth: numOrNull(c.target_azimuth_deg), targetMoonSeparation: numOrNull(c.target_moon_separation_deg),
    unavailable: typeof c.unavailable === 'string' ? clean(c.unavailable, 120) : null,
  };
}

export function parseLog(raw: unknown): LogEntry | null {
  if (!isRec(raw) || typeof raw.id !== 'number' || !Number.isInteger(raw.id) || raw.id < 1) return null;
  const when = typeof raw.observed_at === 'string' ? raw.observed_at.slice(0, 40) : '';
  if (Number.isNaN(Date.parse(when))) return null;
  const eq = isRec(raw.equipment) && typeof raw.equipment.id === 'number' && asKind(raw.equipment.kind)
    ? { id: raw.equipment.id, name: clean(raw.equipment.name, 80), kind: asKind(raw.equipment.kind) as EquipmentKind }
    : null;
  const seeing = numOrNull(raw.seeing);
  return {
    id: raw.id, objectName: clean(raw.object_name, 120), objectSlug: slugOf(raw.object_slug), observedAt: when,
    lat: numOrNull(raw.lat) ?? 0, lon: numOrNull(raw.lon) ?? 0, equipment: eq,
    seeing: seeing !== null && seeing >= 1 && seeing <= 5 ? seeing : null,
    notes: typeof raw.notes === 'string' ? raw.notes.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, 2000) : '',
    conditions: parseConditions(raw.conditions),
  };
}

export function parseLogPage(raw: unknown): LogPage {
  if (!isRec(raw)) throw new Error('Bad log payload');
  return {
    items: (Array.isArray(raw.items) ? raw.items : []).flatMap((i) => parseLog(i) ?? []),
    total: count(raw.total), limit: count(raw.limit), offset: count(raw.offset),
  };
}

export function parseEquipment(raw: unknown): Equipment | null {
  if (!isRec(raw) || typeof raw.id !== 'number') return null;
  const kind = asKind(raw.kind);
  return kind ? { id: raw.id, name: clean(raw.name, 80), kind, apertureMm: numOrNull(raw.aperture_mm) } : null;
}
export const parseEquipmentList = (raw: unknown): Equipment[] =>
  (Array.isArray(raw) ? raw.slice(0, 50) : []).flatMap((e) => parseEquipment(e) ?? []);

function counts(v: unknown): Record<string, number> {
  if (!isRec(v)) return {};
  return Object.fromEntries(Object.entries(v).slice(0, 200).flatMap(([k, n]) => (typeof n === 'number' && Number.isFinite(n) ? [[clean(k, 40), n] as const] : [])));
}

export function parseProfile(raw: unknown): Profile {
  if (!isRec(raw)) throw new Error('Bad profile payload');
  return {
    total: count(raw.total), distinctObjects: count(raw.distinct_objects), daysObserved: count(raw.days_observed),
    lastObservedAt: typeof raw.last_observed_at === 'string' ? raw.last_observed_at.slice(0, 40) : null,
    byEquipment: counts(raw.by_equipment), byKind: counts(raw.by_kind), activity: counts(raw.activity),
    topObjects: (Array.isArray(raw.top_objects) ? raw.top_objects.slice(0, 5) : []).flatMap((o) =>
      isRec(o) ? [{ name: clean(o.name, 120), count: count(o.count) }] : []),
    suggestions: (Array.isArray(raw.suggestions) ? raw.suggestions.slice(0, 5) : []).flatMap((s): Suggestion[] =>
      isRec(s) ? [{ id: clean(s.id, 40), title: clean(s.title, 120), reason: clean(s.reason, 300), link: safeLink(s.link), conceptSlug: slugOf(s.concept_slug) }] : []),
  };
}