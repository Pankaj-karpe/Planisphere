export const G = 6.6743e-11;
export const C = 299_792_458;
export const HC_EV_NM = 1239.841984; // h*c in eV*nm
export const EV_J = 1.602176634e-19;
export const M_EARTH = 5.972e24;
export const R_EARTH_M = 6.371e6;
export const R_SUN_KM = 695_700;
export const AU_KM = 149_597_870.7;
export const MOON_KM = 384_400;
export const LY_KM = 9.4607e12;

export const escapeVelocity = (massKg: number, radiusM: number): number => Math.sqrt((2 * G * massKg) / radiusM);
export const schwarzschildRadius = (massKg: number): number => (2 * G * massKg) / (C * C);
export const photonEnergyEv = (nm: number): number => HC_EV_NM / nm;
export const photonEnergyJ = (nm: number): number => photonEnergyEv(nm) * EV_J;
export const frequencyHz = (nm: number): number => C / (nm * 1e-9);
export const lightTravelSeconds = (km: number): number => (km * 1000) / C;
/** How many times brighter a star of magnitude `bright` is than one of magnitude `faint`. */
export const fluxRatio = (faint: number, bright: number): number => 10 ** (0.4 * (faint - bright));
export const remnantRadiusLy = (kmPerS: number, years: number): number => (kmPerS * years * 3.15576e7) / LY_KM;

/** Simple Chandrasekhar-style white-dwarf radius (km) for a mass in solar masses. */
export function whiteDwarfRadiusKm(m: number): number {
  if (m <= 0 || m >= 1.44) return 0;
  return 0.0126 * R_SUN_KM * m ** (-1 / 3) * Math.sqrt(1 - (m / 1.44) ** (4 / 3));
}

export function formatMeters(m: number): string {
  if (!Number.isFinite(m) || m <= 0) return '—';
  if (m >= 1000) return `${(m / 1000).toLocaleString(undefined, { maximumSignificantDigits: 4 })} km`;
  if (m >= 1) return `${m.toPrecision(3)} m`;
  if (m >= 1e-3) return `${(m * 1000).toPrecision(3)} mm`;
  return `${m.toExponential(2)} m`;
}

export function formatMass(earths: number): string {
  if (earths < 0.01) return earths.toExponential(1);
  if (earths < 1) return earths.toFixed(3);
  if (earths < 100) return earths.toFixed(2);
  return Math.round(earths).toLocaleString();
}

/** CIE-style approximation: visible wavelength (nm) to an sRGB colour. */
export function wavelengthToRgb(nm: number): [number, number, number] {
  let r = 0; let g = 0; let b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 780) { r = 1; }
  const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1;
  const fix = (v: number): number => Math.round(255 * Math.pow(Math.max(0, v) * f, 0.8));
  return [fix(r), fix(g), fix(b)];
}