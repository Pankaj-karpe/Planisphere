import type { BodyId } from '@/engine/core/ephemeris';

export const SOLAR_BODY_IDS = [
  'sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
] as const;
export type SolarBodyId = (typeof SOLAR_BODY_IDS)[number];

export interface SolarBody {
  id: SolarBodyId;
  name: string;
  type: 'Star' | 'Planet' | 'Moon';
  blurb: string;
  diameter: string;
  distance: string;
  rotation: string;
  orbit: string;
  tiltDeg: number;
  hasRings: boolean;
  color: string; // CSS color used for thumbnails
  ephemerisId: BodyId | null; // null = Earth (we are standing on it)
}

export const SOLAR_BODIES: Record<SolarBodyId, SolarBody> = {
  sun: { id: 'sun', name: 'Sun', type: 'Star', blurb: 'The star at the center of the solar system. Never look at it directly or through optics without a certified solar filter.', diameter: '1,391,400 km', distance: '149.6 million km from Earth (1 AU)', rotation: '~25 Earth days at the equator', orbit: 'About 230 million years around the Milky Way', tiltDeg: 7.25, hasRings: false, color: '#ffb23d', ephemerisId: 'sun' },
  mercury: { id: 'mercury', name: 'Mercury', type: 'Planet', blurb: 'The smallest planet and the closest to the Sun. Always seen low in twilight.', diameter: '4,879 km', distance: '0.39 AU from the Sun', rotation: '58.6 Earth days', orbit: '88 Earth days', tiltDeg: 0.03, hasRings: false, color: '#a9a39a', ephemerisId: 'mercury' },
  venus: { id: 'venus', name: 'Venus', type: 'Planet', blurb: 'Wrapped in thick clouds, it is the brightest planet in our sky.', diameter: '12,104 km', distance: '0.72 AU from the Sun', rotation: '243 Earth days (retrograde)', orbit: '224.7 Earth days', tiltDeg: 177.4, hasRings: false, color: '#ecd9a6', ephemerisId: 'venus' },
  earth: { id: 'earth', name: 'Earth', type: 'Planet', blurb: 'Our home world, the only place known to host life.', diameter: '12,742 km', distance: '1 AU from the Sun (149.6 million km)', rotation: '23 h 56 min', orbit: '365.25 days', tiltDeg: 23.4, hasRings: false, color: '#2f6fd1', ephemerisId: null },
  moon: { id: 'moon', name: 'Moon', type: 'Moon', blurb: "Earth's only natural satellite. It always shows us the same face.", diameter: '3,474 km', distance: '384,400 km from Earth', rotation: '27.3 days (tidally locked)', orbit: '27.3 days around Earth', tiltDeg: 6.7, hasRings: false, color: '#b4b6bf', ephemerisId: 'moon' },
  mars: { id: 'mars', name: 'Mars', type: 'Planet', blurb: 'The red planet: cold desert, polar ice caps and the tallest volcano known.', diameter: '6,779 km', distance: '1.52 AU from the Sun', rotation: '24 h 37 min', orbit: '687 Earth days', tiltDeg: 25.2, hasRings: false, color: '#c1542e', ephemerisId: 'mars' },
  jupiter: { id: 'jupiter', name: 'Jupiter', type: 'Planet', blurb: 'A gas giant with banded clouds and a storm bigger than Earth. Its four big moons show in binoculars.', diameter: '139,820 km', distance: '5.20 AU from the Sun', rotation: '9 h 56 min', orbit: '11.86 years', tiltDeg: 3.1, hasRings: false, color: '#d9b48a', ephemerisId: 'jupiter' },
  saturn: { id: 'saturn', name: 'Saturn', type: 'Planet', blurb: 'The ringed planet. Even a small telescope shows the rings.', diameter: '116,460 km', distance: '9.5 AU from the Sun', rotation: '10 h 33 min', orbit: '29.4 years', tiltDeg: 26.7, hasRings: true, color: '#e6d3a3', ephemerisId: 'saturn' },
  uranus: { id: 'uranus', name: 'Uranus', type: 'Planet', blurb: 'An ice giant that rolls around the Sun tipped on its side.', diameter: '50,724 km', distance: '19.2 AU from the Sun', rotation: '17 h 14 min (retrograde)', orbit: '84 years', tiltDeg: 97.8, hasRings: false, color: '#9fe3e8', ephemerisId: 'uranus' },
  neptune: { id: 'neptune', name: 'Neptune', type: 'Planet', blurb: 'The farthest planet. Needs a telescope to see.', diameter: '49,244 km', distance: '30.1 AU from the Sun', rotation: '16 h 6 min', orbit: '164.8 years', tiltDeg: 28.3, hasRings: false, color: '#3f66d6', ephemerisId: 'neptune' },
};

export function isSolarBodyId(value: string): value is SolarBodyId {
  return (SOLAR_BODY_IDS as readonly string[]).includes(value);
}