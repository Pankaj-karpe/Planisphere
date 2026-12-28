import type { SolarBodyId } from '@/data/solarSystem';

export interface ImageAsset {
  file: string; // served from /public
  credit: string; // shown ONLY if the file actually loaded
  sourceUrl?: string;
}

const SSS = 'Solar System Scope, CC BY 4.0 (based on NASA data)';
const SSS_URL = 'https://www.solarsystemscope.com/textures/';
const tex = (name: string, ext = 'jpg'): ImageAsset => ({
  file: `/textures/planets/${name}.${ext}`,
  credit: SSS,
  sourceUrl: SSS_URL,
});

/** Real equirectangular textures. If a file is missing the viewer draws a procedural one. */
export const TEXTURE_ASSETS: Record<SolarBodyId, ImageAsset> = {
  sun: tex('sun'),
  mercury: tex('mercury'),
  venus: tex('venus'),
  earth: tex('earth'),
  moon: tex('moon'),
  mars: tex('mars'),
  jupiter: tex('jupiter'),
  saturn: tex('saturn'),
  uranus: tex('uranus'),
  neptune: tex('neptune'),
};
export const SATURN_RING: ImageAsset = tex('saturn_ring', 'png');
export const EARTH_CLOUDS: ImageAsset = tex('earth_clouds');

const COMMONS = 'Wikimedia Commons: see the file page for the exact credit and licence';
const commonsPage = (file: string): string => `https://commons.wikimedia.org/wiki/File:${file}`;

/** Photos for catalog pages. Add your own files at these paths; set `credit` to the real source. */
export const OBJECT_IMAGES: Record<string, ImageAsset> = {
  m31: { file: '/images/objects/m31.jpg', credit: COMMONS, sourceUrl: commonsPage('Andromeda_Galaxy_(with_h-alpha).jpg') },
  m42: { file: '/images/objects/m42.jpg', credit: COMMONS, sourceUrl: commonsPage('Orion_Nebula_-_Hubble_2006_mosaic_18000.jpg') },
  m45: { file: '/images/objects/m45.jpg', credit: COMMONS, sourceUrl: commonsPage('Pleiades_large.jpg') },
  m51: { file: '/images/objects/m51.jpg', credit: COMMONS, sourceUrl: commonsPage('Messier51_sRGB.jpg') },
  m1: { file: '/images/objects/m1.jpg', credit: COMMONS, sourceUrl: commonsPage('Crab_Nebula.jpg') },
  m57: { file: '/images/objects/m57.jpg', credit: COMMONS, sourceUrl: commonsPage('M57_The_Ring_Nebula.JPG') },
  m13: { file: '/images/objects/m13.jpg', credit: COMMONS },
  sirius: { file: '/images/objects/sirius.jpg', credit: COMMONS, sourceUrl: commonsPage('Sirius_A_and_B_Hubble_photo.jpg') },
};

export interface HeroMarker {
  slug: string;
  name: string;
  x: number; // 0..1 across the image
  y: number; // 0..1 down the image
  r: number; // radius as a fraction of the image width
}

/**
 * Home hero. The marker positions match the attached 1616x1212 Andromeda photo (eyeballed).
 * With a differently shaped image the markers hide themselves. Put the real photographer and
 * licence in `credit` (shown to visitors when non-empty).
 */
export const HERO_IMAGE = {
  file: '/images/hero/andromeda.jpg',
  width: 1616,
  height: 1212,
  credit: '',
  markers: [
    { slug: 'm31', name: 'M31 · Andromeda Galaxy', x: 0.497, y: 0.498, r: 0.045 },
    { slug: 'm32', name: 'M32 · Satellite galaxy', x: 0.342, y: 0.501, r: 0.025 },
    { slug: 'm110', name: 'M110 · Satellite galaxy', x: 0.66, y: 0.731, r: 0.04 },
  ] satisfies HeroMarker[],
};