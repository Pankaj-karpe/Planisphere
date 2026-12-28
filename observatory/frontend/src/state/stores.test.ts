import { beforeEach, describe, expect, it } from 'vitest';
import { useLocationStore, sanitizePlace } from '@/state/locationStore';
import { DEFAULT_SETTINGS, sanitizeSettings } from '@/state/settingsStore';
import { MAX_TIME_MS, useTimeStore } from '@/state/timeStore';

describe('settings', () => {
  it('replaces garbage with defaults', () => {
    expect(sanitizeSettings({ theme: '<script>', quality: 5 })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid values', () => {
    expect(sanitizeSettings({ theme: 'night' }).theme).toBe('night');
  });
});

describe('location', () => {
  beforeEach(() => useLocationStore.getState().clear());

  it('rejects invalid coordinates and changes nothing', () => {
    expect(useLocationStore.getState().setPlace(91, 0, 'manual')).toBe(false);
    expect(useLocationStore.getState().setPlace(Number.NaN, 0, 'gps')).toBe(false);
    expect(useLocationStore.getState().place).toBeNull();
  });
  it('rounds to about 1 km', () => {
    useLocationStore.getState().setPlace(18.5204, 73.8567, 'gps');
    expect(useLocationStore.getState().place).toMatchObject({ lat: 18.52, lon: 73.86 });
  });
  it('rejects tampered saved data', () => {
    expect(sanitizePlace({ lat: 'x', lon: 1 })).toBeNull();
    expect(sanitizePlace({ lat: 0, lon: 0, label: 'a\u0000b' })?.label).toBe('ab');
  });
});

describe('time', () => {
  beforeEach(() => useTimeStore.getState().goLive());

  it('clamps to the supported range', () => {
    useTimeStore.getState().setCustom(Number.MAX_SAFE_INTEGER);
    expect(useTimeStore.getState().customMs).toBe(MAX_TIME_MS);
  });
  it('ignores NaN and Infinity', () => {
    useTimeStore.getState().setCustom(Number.NaN);
    useTimeStore.getState().shiftMinutes(Number.POSITIVE_INFINITY);
    expect(useTimeStore.getState().customMs).toBeNull();
  });
});