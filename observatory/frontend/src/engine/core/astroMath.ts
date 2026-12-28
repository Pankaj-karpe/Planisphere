export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export const clamp = (value: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, value));
export const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;
export const julianDate = (ms: number): number => 2451545.0 + (ms - J2000_MS) / 86_400_000;

/** Local sidereal time in degrees. */
export function lstDeg(jd: number, lonDeg: number): number {
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + lonDeg);
}

export interface Horizontal {
  alt: number; // degrees above horizon
  az: number; // degrees, 0 = north, 90 = east
}

export function equatorialToHorizontal(
  raDeg: number,
  decDeg: number,
  lst: number,
  latDeg: number,
): Horizontal {
  const hourAngle = (lst - raDeg) * DEG;
  const dec = decDeg * DEG;
  const lat = latDeg * DEG;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(hourAngle);
  const alt = Math.asin(clamp(sinAlt, -1, 1));
  const az =
    Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat),
    ) + Math.PI;
  return { alt: alt * RAD, az: norm360(az * RAD) };
}

/** Scene frame used by the 3D sky: +x = east, +y = up, -z = north. */
export function horizontalToVector(altDeg: number, azDeg: number, radius = 1): [number, number, number] {
  const alt = altDeg * DEG;
  const az = azDeg * DEG;
  const c = Math.cos(alt);
  return [radius * c * Math.sin(az), radius * Math.sin(alt), -radius * c * Math.cos(az)];
}

/** First-order precession from J2000 to J2000 + `years`. */
export function precessEquatorial(raDeg: number, decDeg: number, years: number) {
  const m = 0.012812 * years;
  const n = 0.005567 * years;
  const ra = raDeg * DEG;
  const dec = clamp(decDeg, -89.5, 89.5) * DEG;
  return {
    ra: norm360(raDeg + m + n * Math.sin(ra) * Math.tan(dec)),
    dec: clamp(decDeg + n * Math.cos(ra), -90, 90),
  };
}

export function formatRa(raDeg: number): string {
  const total = Math.round((norm360(raDeg) / 15) * 3600) % 86_400;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatDec(decDeg: number): string {
  const sign = decDeg < 0 ? '−' : '+';
  const total = Math.round(Math.abs(decDeg) * 3600);
  const d = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}′ ${String(s).padStart(2, '0')}″`;
}