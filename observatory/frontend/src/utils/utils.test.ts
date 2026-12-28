import { describe, expect, it } from 'vitest';
import { compassDirection } from '@/utils/astro';
import { formatClock, formatMagnitude } from '@/utils/format';
import { roundCoord, validateLatLon } from '@/utils/geo';

describe('geo', () => {
  it('accepts real coordinates', () => {
    expect(validateLatLon(18.52, 73.86)).toEqual({ lat: 18.52, lon: 73.86 });
  });
  it.each([[91, 0], [0, 181], [NaN, 0], [0, Infinity], ['1', 2], [null, 0]])(
    'rejects %s, %s',
    (lat, lon) => expect(validateLatLon(lat, lon)).toBeNull(),
  );
  it('never returns negative zero', () => {
    expect(Object.is(roundCoord(-0.001), 0)).toBe(true);
  });
});

describe('astro and format', () => {
  it('names compass points', () => {
    expect(compassDirection(0)).toBe('N');
    expect(compassDirection(90)).toBe('E');
    expect(compassDirection(359)).toBe('N');
    expect(compassDirection(-90)).toBe('W');
  });
  it('handles bad input without crashing', () => {
    expect(formatClock('garbage', false)).toBe('—');
    expect(formatMagnitude(null)).toBe('—');
  });
});