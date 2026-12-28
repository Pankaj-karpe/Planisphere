import { describe, expect, it } from 'vitest';
import { localInputToIso, toLocalInputValue, validateEntry } from '@/features/notebook/format';
import { parseLog, parseProfile, safeLink } from '@/features/notebook/types';

const log = { id: 3, object_name: 'Moon', object_slug: 'moon', observed_at: '2026-12-20T20:00:00Z', lat: 1, lon: 2, equipment: null, seeing: 4, notes: 'ok', conditions: { moon_phase: 'Full Moon', sky: 'dark', target_altitude_deg: 40 } };

describe('parsing', () => {
  it('accepts a good entry and strips bad slugs and control characters', () => {
    const e = parseLog({ ...log, object_slug: '../x', notes: 'a\u0000b' });
    expect(e?.objectSlug).toBeNull();
    expect(e?.notes).toBe('ab');
    expect(e?.conditions.sky).toBe('dark');
  });
  it('rejects garbage', () => {
    expect(parseLog({ ...log, id: 0 })).toBeNull();
    expect(parseLog({ ...log, observed_at: 'nope' })).toBeNull();
    expect(parseLog('x')).toBeNull();
    expect(parseLog({ ...log, seeing: 9 })?.seeing).toBeNull();
  });
  it('only allows site-relative suggestion links', () => {
    expect(safeLink('/notebook/new?object=m42')).toBe('/notebook/new?object=m42');
    for (const bad of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', 5]) expect(safeLink(bad)).toBe('/tonight');
  });
  it('survives a hostile profile', () => {
    const p = parseProfile({ total: -5, activity: { '2026-12-01': 'x', ok: 2 }, suggestions: [{ id: 'a', title: 't', reason: 'r', link: '//x.io' }] });
    expect(p.total).toBe(0);
    expect(p.activity).toEqual({ ok: 2 });
    expect(p.suggestions[0]?.link).toBe('/tonight');
  });
});

describe('form helpers', () => {
  it('round-trips local time to a UTC ISO string', () => {
    const d = new Date(2026, 11, 24, 21, 30);
    expect(localInputToIso(toLocalInputValue(d))).toBe(d.toISOString());
    expect(localInputToIso('garbage')).toBeNull();
  });
  it('validates entries', () => {
    const now = Date.UTC(2026, 11, 24);
    const ok = { name: 'Moon', whenIso: '2026-12-20T00:00:00.000Z', hasPlace: true, notes: '', nowMs: now };
    expect(validateEntry(ok)).toBeNull();
    expect(validateEntry({ ...ok, name: ' ' })).toMatch(/observed/);
    expect(validateEntry({ ...ok, hasPlace: false })).toMatch(/location/);
    expect(validateEntry({ ...ok, whenIso: '2027-01-01T00:00:00.000Z' })).toMatch(/future/);
    expect(validateEntry({ ...ok, whenIso: null })).toMatch(/valid/);
  });
});