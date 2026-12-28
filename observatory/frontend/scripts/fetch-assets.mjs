// Downloads real planet textures and deep-sky photos into public/.  Run:  npm run assets
// Existing files are never overwritten (so your own images win). Use --force to replace.
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const UA = 'ObservatoryApp/0.1 (personal learning project)';
const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = ['solarsystemscope.com', 'wikimedia.org']; // checked again after redirects
const force = process.argv.includes('--force');

const sss = (name) => `https://www.solarsystemscope.com/textures/download/${name}`;
const commons = (file) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1600`;

const JOBS = [
  ['textures/planets/sun.jpg', sss('2k_sun.jpg')],
  ['textures/planets/mercury.jpg', sss('2k_mercury.jpg')],
  ['textures/planets/venus.jpg', sss('2k_venus_atmosphere.jpg')],
  ['textures/planets/earth.jpg', sss('2k_earth_daymap.jpg')],
  ['textures/planets/earth_clouds.jpg', sss('2k_earth_clouds.jpg')],
  ['textures/planets/moon.jpg', sss('2k_moon.jpg')],
  ['textures/planets/mars.jpg', sss('2k_mars.jpg')],
  ['textures/planets/jupiter.jpg', sss('2k_jupiter.jpg')],
  ['textures/planets/saturn.jpg', sss('2k_saturn.jpg')],
  ['textures/planets/saturn_ring.png', sss('2k_saturn_ring_alpha.png')],
  ['textures/planets/uranus.jpg', sss('2k_uranus.jpg')],
  ['textures/planets/neptune.jpg', sss('2k_neptune.jpg')],
  ['images/objects/m31.jpg', commons('Andromeda_Galaxy_(with_h-alpha).jpg')],
  ['images/objects/m42.jpg', commons('Orion_Nebula_-_Hubble_2006_mosaic_18000.jpg')],
  ['images/objects/m45.jpg', commons('Pleiades_large.jpg')],
  ['images/objects/m51.jpg', commons('Messier51_sRGB.jpg')],
  ['images/objects/m1.jpg', commons('Crab_Nebula.jpg')],
  ['images/objects/m57.jpg', commons('M57_The_Ring_Nebula.JPG')],
  ['images/objects/sirius.jpg', commons('Sirius_A_and_B_Hubble_photo.jpg')],
];

const hostAllowed = (host) => ALLOWED.some((d) => host === d || host.endsWith(`.${d}`));
const exists = (p) => access(p).then(() => true, () => false);
const isImage = (b) =>
  (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
  (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

let ok = 0;
let skipped = 0;
const failed = [];

for (const [rel, url] of JOBS) {
  const dest = join(PUBLIC, rel);
  if (!force && (await exists(dest))) {
    skipped += 1;
    console.log(`skip   ${rel} (already there)`);
    continue;
  }
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!hostAllowed(new URL(res.url).hostname)) throw new Error('redirected to an unexpected host');
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > MAX_BYTES) throw new Error('file too large');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('file too large');
    if (buf.length < 5_000 || !isImage(buf)) throw new Error('not a JPEG/PNG image');
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, buf);
    ok += 1;
    console.log(`ok     ${rel} (${(buf.length / 1e6).toFixed(2)} MB)`);
  } catch (error) {
    failed.push(rel);
    console.log(`FAILED ${rel}: ${error instanceof Error ? error.message : error}`);
  }
  await pause(400);
}

console.log(`\n${ok} downloaded, ${skipped} skipped, ${failed.length} failed.`);
if (failed.length > 0) {
  console.log('Failed files: save them by hand at the same path under frontend/public/.');
  console.log('Planets:  https://www.solarsystemscope.com/textures/  (CC BY 4.0)');
  console.log('Photos:   search the object name on commons.wikimedia.org, check the licence.');
}