import { clamp } from '@/engine/core/astroMath';

export interface StarRow {
  hip: number | null;
  ra: number;
  dec: number;
  mag: number;
  ci: number;
  name: string | null;
}
export interface ConstellationDef {
  id: string;
  name: string;
  lines: [number, number][];
}
export interface SkyData {
  stars: StarRow[];
  constellations: ConstellationDef[];
  byHip: Map<number, StarRow>;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[^\x00-\x7f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json(); // throws if the dev server answered with an HTML fallback page
}

function parseStars(raw: unknown): StarRow[] {
  const list = (raw as { stars?: unknown } | null)?.stars;
  if (!Array.isArray(list)) throw new Error('Invalid star file');
  const out: StarRow[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [hip, ra, dec, mag, ci, name] = row as unknown[];
    if (!isNum(ra) || !isNum(dec) || !isNum(mag)) continue;
    if (ra < 0 || ra >= 360 || dec < -90 || dec > 90) continue;
    out.push({
      hip: isNum(hip) ? hip : null,
      ra, dec, mag,
      ci: isNum(ci) ? ci : 0.6,
      name: typeof name === 'string' && name ? name.slice(0, 60) : null,
    });
  }
  return out;
}

function parseConstellations(raw: unknown): ConstellationDef[] {
  const list = (raw as { constellations?: unknown } | null)?.constellations;
  if (!Array.isArray(list)) return [];
  const out: ConstellationDef[] = [];
  for (const item of list) {
    const c = item as { id?: unknown; name?: unknown; lines?: unknown } | null;
    if (!c || typeof c.id !== 'string' || typeof c.name !== 'string' || !Array.isArray(c.lines)) continue;
    const lines: [number, number][] = [];
    for (const pair of c.lines) {
      if (Array.isArray(pair) && isNum(pair[0]) && isNum(pair[1])) lines.push([pair[0], pair[1]]);
    }
    out.push({ id: c.id.slice(0, 8), name: c.name.slice(0, 40), lines });
  }
  return out;
}

let cache: Promise<SkyData> | null = null;

export function loadSkyData(): Promise<SkyData> {
  if (cache) return cache;
  const promise = Promise.all([
    fetchJson('/data/bright_stars.json'),
    fetchJson('/data/constellations.json').catch(() => null),
  ]).then(([starsRaw, linesRaw]) => {
    const stars = parseStars(starsRaw);
    if (stars.length < 100) throw new Error('Star file looks empty');
    const byHip = new Map<number, StarRow>();
    for (const s of stars) if (s.hip !== null) byHip.set(s.hip, s);
    return { stars, constellations: parseConstellations(linesRaw), byHip };
  });
  cache = promise;
  promise.catch(() => {
    cache = null; // allow a retry after the user fixes the files
  });
  return promise;
}

const STOPS: [number, number, number, number][] = [
  [-0.3, 0.61, 0.7, 1.0], [0.0, 0.79, 0.84, 1.0], [0.6, 1.0, 0.96, 0.91],
  [1.0, 1.0, 0.82, 0.6], [1.6, 1.0, 0.64, 0.4], [2.0, 1.0, 0.5, 0.3],
];

/** B-V color index to an approximate star color, each channel 0..1. */
export function ciToRgb(ci: number): [number, number, number] {
  const c = clamp(ci, -0.3, 2.0);
  for (let i = 1; i < STOPS.length; i += 1) {
    const a = STOPS[i - 1];
    const b = STOPS[i];
    if (!a || !b || c > b[0]) continue;
    const t = (c - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
  return [1, 0.5, 0.3];
}