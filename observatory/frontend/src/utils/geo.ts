/** Returns the coordinates if they are real, otherwise null. NaN and Infinity are rejected. */
export function validateLatLon(lat: unknown, lon: unknown): { lat: number; lon: number } | null {
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/** 2 decimals is about 1 km: enough for the sky, and it avoids storing an exact home address. */
export function roundCoord(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor + 0; // "+ 0" turns -0 into 0
}