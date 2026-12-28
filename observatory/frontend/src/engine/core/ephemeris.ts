/**
 * Low-precision positions of the Sun, Moon and planets (P. Schlyter's method).
 * Good to well under a degree: plenty for drawing the sky and for scrubbing time.
 * The backend (Skyfield) stays the source of truth for rise/set times.
 */
import { DEG, RAD, julianDate, norm360 } from '@/engine/core/astroMath';

export const BODY_IDS = [
  'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
] as const;
export type BodyId = (typeof BODY_IDS)[number];

type Coef = [number, number]; // [value at d = 0, change per day]
interface Table { N: Coef; i: Coef; w: Coef; a: Coef; e: Coef; M: Coef }
interface Elements { N: number; i: number; w: number; a: number; e: number; M: number }

const TABLE: Record<BodyId, Table> = {
  sun: { N: [0, 0], i: [0, 0], w: [282.9404, 4.70935e-5], a: [1, 0], e: [0.016709, -1.151e-9], M: [356.047, 0.9856002585] },
  moon: { N: [125.1228, -0.0529538083], i: [5.1454, 0], w: [318.0634, 0.1643573223], a: [60.2666, 0], e: [0.0549, 0], M: [115.3654, 13.0649929509] },
  mercury: { N: [48.3313, 3.24587e-5], i: [7.0047, 5.0e-8], w: [29.1241, 1.01444e-5], a: [0.387098, 0], e: [0.205635, 5.59e-10], M: [168.6562, 4.0923344368] },
  venus: { N: [76.6799, 2.4659e-5], i: [3.3946, 2.75e-8], w: [54.891, 1.38374e-5], a: [0.72333, 0], e: [0.006773, -1.302e-9], M: [48.0052, 1.6021302244] },
  mars: { N: [49.5574, 2.11081e-5], i: [1.8497, -1.78e-8], w: [286.5016, 2.92961e-5], a: [1.523688, 0], e: [0.093405, 2.516e-9], M: [18.6021, 0.5240207766] },
  jupiter: { N: [100.4542, 2.76854e-5], i: [1.303, -1.557e-7], w: [273.8777, 1.64505e-5], a: [5.20256, 0], e: [0.048498, 4.469e-9], M: [19.895, 0.0830853001] },
  saturn: { N: [113.6634, 2.3898e-5], i: [2.4886, -1.081e-7], w: [339.3939, 2.97661e-5], a: [9.55475, 0], e: [0.055546, -9.499e-9], M: [316.967, 0.0334442282] },
  uranus: { N: [74.0005, 1.3978e-5], i: [0.7733, 1.9e-8], w: [96.6612, 3.0565e-5], a: [19.18171, -1.55e-8], e: [0.047318, 7.45e-9], M: [142.5905, 0.011725806] },
  neptune: { N: [131.7806, 3.0173e-5], i: [1.77, -2.55e-7], w: [272.8461, -6.027e-6], a: [30.05826, 3.313e-8], e: [0.008606, 2.15e-9], M: [260.2471, 0.005995147] },
};

const sd = (deg: number): number => Math.sin(deg * DEG);
const cd = (deg: number): number => Math.cos(deg * DEG);
const at = (c: Coef, d: number): number => c[0] + c[1] * d;

function elements(id: BodyId, d: number): Elements {
  const t = TABLE[id];
  return {
    N: norm360(at(t.N, d)), i: at(t.i, d), w: norm360(at(t.w, d)),
    a: at(t.a, d), e: at(t.e, d), M: norm360(at(t.M, d)),
  };
}

function kepler(mDeg: number, e: number): number {
  const m = mDeg * DEG;
  let ea = m + e * Math.sin(m) * (1 + e * Math.cos(m));
  for (let k = 0; k < 12; k += 1) {
    const delta = (ea - e * Math.sin(ea) - m) / (1 - e * Math.cos(ea));
    ea -= delta;
    if (Math.abs(delta) < 1e-9) break;
  }
  return ea;
}

function orbit(el: Elements) {
  const ea = kepler(el.M, el.e);
  const xv = el.a * (Math.cos(ea) - el.e);
  const yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(ea);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const n = el.N * DEG;
  const inc = el.i * DEG;
  const vw = v + el.w * DEG;
  return {
    r,
    x: r * (Math.cos(n) * Math.cos(vw) - Math.sin(n) * Math.sin(vw) * Math.cos(inc)),
    y: r * (Math.sin(n) * Math.cos(vw) + Math.cos(n) * Math.sin(vw) * Math.cos(inc)),
    z: r * Math.sin(vw) * Math.sin(inc),
  };
}

export interface Equatorial {
  ra: number; // degrees
  dec: number; // degrees
  dist: number; // AU (Moon: Earth radii)
}

function eclipticToEquatorial(x: number, y: number, z: number, d: number): Equatorial {
  const ecl = (23.4393 - 3.563e-7 * d) * DEG;
  const ye = y * Math.cos(ecl) - z * Math.sin(ecl);
  const ze = y * Math.sin(ecl) + z * Math.cos(ecl);
  return {
    ra: norm360(Math.atan2(ye, x) * RAD),
    dec: Math.atan2(ze, Math.hypot(x, ye)) * RAD,
    dist: Math.hypot(x, ye, ze),
  };
}

function fromSpherical(lonDeg: number, latDeg: number, r: number) {
  return {
    x: r * cd(latDeg) * cd(lonDeg),
    y: r * cd(latDeg) * sd(lonDeg),
    z: r * sd(latDeg),
  };
}

function moonEquatorial(d: number): Equatorial {
  const sun = elements('sun', d);
  const el = elements('moon', d);
  const o = orbit(el);
  let lon = Math.atan2(o.y, o.x) * RAD;
  let lat = Math.atan2(o.z, Math.hypot(o.x, o.y)) * RAD;
  let r = o.r;
  const ms = sun.M;
  const mm = el.M;
  const lm = mm + el.w + el.N;
  const dd = lm - (ms + sun.w);
  const f = lm - el.N;
  lon +=
    -1.274 * sd(mm - 2 * dd) + 0.658 * sd(2 * dd) - 0.186 * sd(ms) - 0.059 * sd(2 * mm - 2 * dd) -
    0.057 * sd(mm - 2 * dd + ms) + 0.053 * sd(mm + 2 * dd) + 0.046 * sd(2 * dd - ms) +
    0.041 * sd(mm - ms) - 0.035 * sd(dd) - 0.031 * sd(mm + ms) - 0.015 * sd(2 * f - 2 * dd) +
    0.011 * sd(mm - 4 * dd);
  lat +=
    -0.173 * sd(f - 2 * dd) - 0.055 * sd(mm - f - 2 * dd) - 0.046 * sd(mm + f - 2 * dd) +
    0.033 * sd(f + 2 * dd) + 0.017 * sd(2 * mm + f);
  r += -0.58 * cd(mm - 2 * dd) - 0.46 * cd(2 * dd);
  const p = fromSpherical(lon, lat, r);
  return { ...eclipticToEquatorial(p.x, p.y, p.z, d), dist: r };
}

export function bodyEquatorial(id: BodyId, ms: number): Equatorial {
  const d = julianDate(ms) - 2451543.5;
  const sunO = orbit(elements('sun', d)); // the Sun as seen from Earth, ecliptic plane
  if (id === 'sun') return eclipticToEquatorial(sunO.x, sunO.y, 0, d);
  if (id === 'moon') return moonEquatorial(d);

  const el = elements(id, d);
  const o = orbit(el);
  let lon = Math.atan2(o.y, o.x) * RAD;
  let lat = Math.atan2(o.z, Math.hypot(o.x, o.y)) * RAD;

  if (id === 'jupiter' || id === 'saturn' || id === 'uranus') {
    const mj = elements('jupiter', d).M;
    const msat = elements('saturn', d).M;
    const mu = elements('uranus', d).M;
    if (id === 'jupiter') {
      lon +=
        -0.332 * sd(2 * mj - 5 * msat - 67.6) - 0.056 * sd(2 * mj - 2 * msat + 21) +
        0.042 * sd(3 * mj - 5 * msat + 21) - 0.036 * sd(mj - 2 * msat) + 0.022 * cd(mj - msat) +
        0.023 * sd(2 * mj - 3 * msat + 52) - 0.016 * sd(mj - 5 * msat - 69);
    } else if (id === 'saturn') {
      lon +=
        0.812 * sd(2 * mj - 5 * msat - 67.6) - 0.229 * cd(2 * mj - 4 * msat - 2) +
        0.119 * sd(mj - 2 * msat - 3) + 0.046 * sd(2 * mj - 6 * msat - 69) +
        0.014 * sd(mj - 3 * msat + 32);
      lat += -0.02 * cd(2 * mj - 4 * msat - 2) + 0.018 * sd(2 * mj - 6 * msat - 49);
    } else {
      lon += 0.04 * sd(msat - 2 * mu + 6) + 0.035 * sd(msat - 3 * mu + 33) - 0.015 * sd(mj - mu + 20);
    }
  }

  const h = fromSpherical(lon, lat, o.r);
  return eclipticToEquatorial(h.x + sunO.x, h.y + sunO.y, h.z, d);
}

/** Moon illumination (0..1) and whether it is waxing. */
export function moonIllumination(ms: number): { fraction: number; waxing: boolean } {
  const sun = bodyEquatorial('sun', ms);
  const moon = bodyEquatorial('moon', ms);
  const cosElong =
    Math.sin(sun.dec * DEG) * Math.sin(moon.dec * DEG) +
    Math.cos(sun.dec * DEG) * Math.cos(moon.dec * DEG) * Math.cos((sun.ra - moon.ra) * DEG);
  return {
    fraction: (1 - Math.max(-1, Math.min(1, cosElong))) / 2,
    waxing: norm360(moon.ra - sun.ra) < 180,
  };
}

// ---------- heliocentric positions for the orrery ----------
export const ORRERY_IDS = [
  'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
] as const;
export type OrreryId = (typeof ORRERY_IDS)[number];

/** Position relative to the Sun in the ecliptic plane, in AU (r = distance from the Sun). */
export interface Heliocentric {
  x: number;
  y: number;
  z: number;
  r: number;
}

function helio(id: OrreryId, d: number, meanAnomaly?: number): Heliocentric {
  if (id === 'earth') {
    // The table stores the Sun as seen from Earth; Earth seen from the Sun is the opposite vector.
    const base = elements('sun', d);
    const o = orbit(meanAnomaly === undefined ? base : { ...base, M: meanAnomaly });
    return { x: -o.x, y: -o.y, z: -o.z, r: o.r };
  }
  const base = elements(id, d);
  const o = orbit(meanAnomaly === undefined ? base : { ...base, M: meanAnomaly });
  return { x: o.x, y: o.y, z: o.z, r: o.r };
}

const dayNumber = (ms: number): number => julianDate(ms) - 2451543.5;

export function heliocentric(id: OrreryId, ms: number): Heliocentric {
  return helio(id, dayNumber(ms));
}

/** One full orbit (closed loop) for drawing the orbit line. */
export function orbitPath(id: OrreryId, ms: number, samples = 180): Heliocentric[] {
  const d = dayNumber(ms);
  const out: Heliocentric[] = [];
  for (let k = 0; k <= samples; k += 1) out.push(helio(id, d, (k / samples) * 360));
  return out;
}