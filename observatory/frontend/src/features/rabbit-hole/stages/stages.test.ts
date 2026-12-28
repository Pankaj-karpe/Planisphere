import { describe, expect, it } from 'vitest';
import { STAGE_FOR, stageFor } from '@/data/conceptStages';
import { getConceptMedia } from '@/data/concepts.media';
import { MODES } from '@/features/rabbit-hole/stages/proceduralModes';
import {
  C, escapeVelocity, fluxRatio, lightTravelSeconds, photonEnergyEv, remnantRadiusLy,
  schwarzschildRadius, wavelengthToRgb, whiteDwarfRadiusKm, M_EARTH, R_EARTH_M,
} from '@/features/rabbit-hole/stages/physics';

describe('physics', () => {
  it('uses the exact speed of light', () => expect(C).toBe(299_792_458));
  it('photon energy at 550 nm is about 2.254 eV', () => expect(photonEnergyEv(550)).toBeCloseTo(2.254, 2));
  it('5 magnitudes is a factor of 100', () => expect(fluxRatio(6, 1)).toBeCloseTo(100, 6));
  it('Moon light time is about 1.28 s', () => expect(lightTravelSeconds(384_400)).toBeCloseTo(1.282, 2));
  it('Earth escape speed is about 11.2 km/s', () =>
    expect(escapeVelocity(M_EARTH, R_EARTH_M) / 1000).toBeCloseTo(11.19, 1));
  it('the Sun would need a radius of about 3 km to be a black hole', () =>
    expect(schwarzschildRadius(1.989e30)).toBeCloseTo(2953, -1));
  it('white dwarf radius shrinks with mass and vanishes at the limit', () => {
    expect(whiteDwarfRadiusKm(0.6)).toBeGreaterThan(7000);
    expect(whiteDwarfRadiusKm(0.6)).toBeLessThan(10_000);
    expect(whiteDwarfRadiusKm(1.0)).toBeLessThan(whiteDwarfRadiusKm(0.6));
    expect(whiteDwarfRadiusKm(1.44)).toBe(0);
  });
  it('a remnant at 1500 km/s for 400 years is about 2 light-years wide in radius', () =>
    expect(remnantRadiusLy(1500, 400)).toBeCloseTo(2.0, 1));
  it('650 nm is red', () => {
    const [r, g, b] = wavelengthToRgb(650);
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
  });
});

describe('stage map', () => {
  it('covers all 42 seeded concepts', () => expect(Object.keys(STAGE_FOR)).toHaveLength(42));
  it('only points at modes that exist', () => {
    for (const spec of Object.values(STAGE_FOR)) if (spec.kind === 'proc') expect(MODES[spec.mode]).toBeDefined();
  });
  it('accepts the "light" alias', () => expect(stageFor('light')?.kind).toBe('light'));
  it('returns nothing for unknown slugs', () => {
    expect(stageFor('nope')).toBeUndefined();
    expect(getConceptMedia('nope')).toBeUndefined();
  });
});