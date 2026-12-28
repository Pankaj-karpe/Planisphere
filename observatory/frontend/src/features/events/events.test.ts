import { describe, expect, it } from 'vitest';
import { headline } from '@/features/events/hooks';
import { buildIcs } from '@/features/events/ics';
import { parseEvents, type SkyEvent } from '@/features/events/types';

const ev = (id: string, importance: 'major' | 'regular', start: string): SkyEvent =>
  ({ id, kind: 'x', importance, title: `T, ${id}; x`, description: 'd', start, body: null, visibility: null });

describe('events', () => {
  it('drops malformed items', () => {
    expect(parseEvents({ events: [{ id: 'a', start: '2026-12-24T00:28:00Z', title: 'Full Moon' }, { id: 'b', start: 'nope' }, 5] })).toHaveLength(1);
    expect(() => parseEvents(null)).toThrow();
  });
  it('picks the next major event, or one from the last 48 hours', () => {
    const now = Date.parse('2026-12-25T00:00:00Z');
    const list = [ev('old', 'major', '2026-12-10T00:00:00Z'), ev('r', 'regular', '2026-12-26T00:00:00Z'), ev('m', 'major', '2026-12-24T00:28:00Z')];
    expect(headline(list, now)?.id).toBe('m');
  });
  it('builds an escaped calendar file with two reminders', () => {
    const ics = buildIcs([ev('a', 'major', '2026-12-24T00:28:00Z')]);
    expect(ics).toContain('DTSTART:20261224T002800Z');
    expect(ics).toContain('SUMMARY:T\\, a\\; x');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics.endsWith('\r\n')).toBe(true);
  });
});