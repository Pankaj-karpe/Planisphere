import * as THREE from 'three';
import type { SolarBodyId } from '@/data/solarSystem';

type RGB = [number, number, number];

function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, v: number): number => smooth(clamp01((v - a) / (b - a)));
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];

/** Value noise that wraps horizontally, so the texture has no seam. */
function valueNoise(u: number, v: number, cx: number, cy: number, seed: number): number {
  const x = u * cx;
  const y = v * cy;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const xa = ((x0 % cx) + cx) % cx;
  const xb = (xa + 1) % cx;
  const ya = Math.min(y0, cy);
  const yb = Math.min(y0 + 1, cy);
  const a = hash(xa, ya, seed);
  const b = hash(xb, ya, seed);
  const c = hash(xa, yb, seed);
  const d = hash(xb, yb, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(u: number, v: number, base: number, seed: number, octaves = 5, stretchY = 1): number {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  let f = base;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise(u, v, f, Math.max(1, Math.round(f * 0.5 * stretchY)), seed + o);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

type Shader = (u: number, v: number) => RGB;

const bands = (
  colors: [RGB, RGB, RGB], count: number, turbulence: number, seed: number,
): Shader => (u, v) => {
  const turb = fbm(u, v, 6, seed, 5, 0.35);
  const band = Math.sin((v + (turb - 0.5) * turbulence) * Math.PI * count) * 0.5 + 0.5;
  const base = mix(colors[0], colors[1], band);
  return mix(base, colors[2], smoothstep(0.55, 0.9, fbm(u, v, 10, seed + 7, 4, 0.3)) * 0.55);
};

const SHADERS: Record<SolarBodyId, Shader> = {
  jupiter: (u, v) => {
    const c = bands([[233, 214, 180], [190, 140, 96], [150, 100, 68]], 14, 0.07, 11)(u, v);
    let du = u - 0.36;
    du -= Math.round(du);
    const spot = clamp01(1 - (du * du) / 0.0035 - ((v - 0.64) ** 2) / 0.0009);
    return mix(c, [196, 84, 58], spot * 0.85);
  },
  saturn: bands([[232, 214, 168], [205, 178, 124], [190, 160, 108]], 18, 0.05, 23),
  uranus: (u, v) => mix([158, 226, 232], [120, 200, 214], clamp01(Math.sin(v * Math.PI * 7) * 0.5 + 0.5) * 0.35 + fbm(u, v, 4, 31, 3) * 0.2),
  neptune: (u, v) => {
    const c = bands([[74, 112, 226], [52, 86, 200], [34, 60, 150]], 12, 0.06, 37)(u, v);
    let du = u - 0.6;
    du -= Math.round(du);
    const spot = clamp01(1 - (du * du) / 0.004 - ((v - 0.55) ** 2) / 0.0014);
    return mix(c, [20, 36, 100], spot * 0.8);
  },
  venus: (u, v) => mix([236, 214, 150], [250, 238, 196], fbm(u, v, 5, 41, 5, 0.4)),
  mercury: (u, v) => {
    const g = 100 + 70 * fbm(u, v, 8, 51, 5);
    const crater = smoothstep(0.62, 0.72, fbm(u, v, 40, 53, 2));
    const k = g * (1 - 0.35 * crater);
    return [k, k * 0.97, k * 0.93];
  },
  moon: (u, v) => {
    const g = 150 + 60 * fbm(u, v, 10, 61, 5);
    const mare = smoothstep(0.52, 0.62, fbm(u, v, 3, 63, 3));
    const crater = smoothstep(0.64, 0.74, fbm(u, v, 48, 65, 2));
    const k = g * (1 - 0.38 * mare) * (1 - 0.25 * crater);
    return [k, k, k * 1.02];
  },
  mars: (u, v) => {
    const n = fbm(u, v, 5, 71, 5);
    let c = mix([186, 92, 52], [112, 52, 32], smoothstep(0.4, 0.7, n));
    c = mix(c, [214, 150, 100], smoothstep(0.62, 0.8, fbm(u, v, 12, 73, 3)) * 0.4);
    const pole = smoothstep(0.07, 0.03, Math.min(v, 1 - v));
    return mix(c, [245, 245, 250], pole);
  },
  earth: (u, v) => {
    const e = fbm(u, v, 3, 81, 6);
    const ocean = mix([8, 42, 102], [30, 100, 170], smoothstep(0.32, 0.52, e));
    const land = mix([52, 112, 54], [150, 126, 86], smoothstep(0.56, 0.78, e));
    let c = mix(ocean, land, smoothstep(0.515, 0.53, e));
    const ice = smoothstep(0.1, 0.05, Math.min(v, 1 - v));
    c = mix(c, [240, 244, 250], ice);
    const cloud = smoothstep(0.56, 0.72, fbm(u, v, 8, 83, 5, 0.6));
    return mix(c, [250, 250, 252], cloud * 0.55);
  },
  sun: (u, v) => {
    const n = fbm(u, v, 24, 91, 4);
    return mix([226, 96, 18], [255, 214, 90], smoothstep(0.3, 0.75, n));
  },
};

export function makeProceduralTexture(id: SolarBodyId): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(w, h);
    const shade = SHADERS[id];
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const [r, g, b] = shade((x + 0.5) / w, (y + 0.5) / h);
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeProceduralRingTexture(): THREE.CanvasTexture {
  const w = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(w, 8);
    for (let x = 0; x < w; x += 1) {
      const t = x / w;
      let a = t < 0.08 ? 0 : t < 0.22 ? 0.25 : t < 0.58 ? 0.85 : t < 0.63 ? 0.06 : 0.7;
      if (t > 0.95) a *= (1 - t) / 0.05;
      a *= 0.55 + 0.45 * valueNoise(t, 0, 90, 1, 5);
      const tone = 190 + 40 * valueNoise(t, 0, 40, 1, 9);
      for (let y = 0; y < 8; y += 1) {
        const i = (y * w + x) * 4;
        img.data[i] = tone;
        img.data[i + 1] = tone * 0.9;
        img.data[i + 2] = tone * 0.72;
        img.data[i + 3] = Math.round(clamp01(a) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}