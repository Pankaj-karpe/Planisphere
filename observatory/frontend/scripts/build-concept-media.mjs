// Finds a real NASA photo for each concept and saves it under public/images/concepts/.
// Results are FIRST SEARCH HITS: they are written with verified:false and shown to visitors as
// "auto-matched". Review them, then set "verified": true (and fix the credit) in the JSON.
// Existing files and verified entries are never overwritten. Options: --force  --only=<slug>
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'images', 'concepts');
const MANIFEST = join(ROOT, 'src', 'data', 'concepts.media.generated.json');
const API = 'https://images-api.nasa.gov';
const ALLOWED = ['images-api.nasa.gov', 'images-assets.nasa.gov'];
const MAX_BYTES = 12 * 1024 * 1024;
const force = process.argv.includes('--force');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? null;

const QUERIES = {
  'light-and-spectra': 'solar spectrum', 'stellar-magnitude': 'star field Hubble', gravity: 'gravitational lensing',
  'binary-systems': 'binary star system', 'gas-clouds': 'interstellar dust cloud', 'nuclear-fusion': 'sun ultraviolet',
  'star-formation': 'Orion Nebula', protostar: 'protostar Hubble', 'main-sequence': 'Sun solar dynamics observatory',
  'stellar-mass': 'massive star Hubble', 'hr-diagram': 'globular cluster Hubble', 'red-giant': 'red giant star',
  'planetary-nebula': 'Ring Nebula', 'electron-degeneracy': 'white dwarf Hubble', 'white-dwarf': 'Sirius B white dwarf',
  'chandrasekhar-limit': 'white dwarf supernova', 'massive-stars': 'Eta Carinae', supergiant: 'Betelgeuse',
  'iron-core': 'supernova remnant Chandra', 'core-collapse': 'SN 1987A', supernova: 'supernova explosion',
  nucleosynthesis: 'Cassiopeia A', 'supernova-remnant': 'Crab Nebula', 'type-ia-supernova': 'Tycho supernova remnant',
  'angular-momentum': 'spiral galaxy', 'neutron-degeneracy': 'neutron star Chandra', 'neutron-star': 'neutron star',
  magnetar: 'magnetar', pulsar: 'pulsar Chandra', 'crab-pulsar': 'Crab pulsar', 'pulsar-timing': 'Fermi pulsar',
  'millisecond-pulsar': 'millisecond pulsar', 'black-hole': 'black hole', 'event-horizon': 'Event Horizon Telescope',
  'accretion-disk': 'accretion disk black hole', 'general-relativity': 'gravitational lens galaxy cluster',
  spacetime: 'warped spacetime', 'gravitational-waves': 'gravitational waves LIGO', interferometry: 'LIGO detector',
  'binary-merger': 'merging black holes', gw150914: 'GW150914', gw170817: 'kilonova GW170817',
};

const exists = (p) => access(p).then(() => true, () => false);
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

async function getJson(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) throw new Error('host not allowed');
  const res = await fetch(url, { headers: { 'User-Agent': 'ObservatoryApp/0.1' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ObservatoryApp/0.1' }, redirect: 'follow', signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!ALLOWED.includes(new URL(res.url).hostname)) throw new Error('redirected to an unexpected host');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES || buf.length < 5_000 || !isJpeg(buf)) throw new Error('not a usable JPEG');
  return buf;
}

async function find(query) {
  const data = await getJson(`${API}/search?q=${encodeURIComponent(query)}&media_type=image&page_size=5`);
  const hit = (data?.collection?.items ?? []).find((i) => i?.data?.[0]?.nasa_id);
  if (!hit) throw new Error('no results');
  const meta = hit.data[0];
  const assets = await getJson(`${API}/asset/${encodeURIComponent(meta.nasa_id)}`);
  const hrefs = (assets?.collection?.items ?? []).map((i) => String(i.href).replace(/^http:/, 'https:'));
  const url = hrefs.find((h) => h.endsWith('~large.jpg')) ?? hrefs.find((h) => h.endsWith('~medium.jpg')) ?? hrefs.find((h) => h.endsWith('.jpg'));
  if (!url) throw new Error('no jpg asset');
  return { meta, url };
}

let manifest = { items: {} };
try { manifest = JSON.parse(await readFile(MANIFEST, 'utf8')); } catch { /* first run */ }
if (typeof manifest !== 'object' || manifest === null || typeof manifest.items !== 'object') manifest = { items: {} };

await mkdir(OUT_DIR, { recursive: true });
let ok = 0;
const failed = [];
for (const [slug, query] of Object.entries(QUERIES)) {
  if (only && only !== slug) continue;
  const dest = join(OUT_DIR, `${slug}.jpg`);
  if (manifest.items[slug]?.verified === true && !force) { console.log(`keep   ${slug} (verified)`); continue; }
  if (!force && (await exists(dest))) {
    console.log(manifest.items[slug] ? `skip   ${slug} (already there)` : `skip   ${slug}: file exists but has no entry in the JSON; add one by hand`);
    continue;
  }
  try {
    const { meta, url } = await find(query);
    await writeFile(dest, await download(url));
    manifest.items[slug] = {
      file: `/images/concepts/${slug}.jpg`,
      title: clean(meta.title, 200) || slug,
      credit: `${clean(meta.photographer || meta.secondary_creator || meta.center || 'NASA', 120)} / NASA Image and Video Library`,
      license: 'NASA media usage guidelines: generally public domain; check the item page',
      sourceUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}`,
      verified: false,
    };
    ok += 1;
    console.log(`ok     ${slug}  <- "${clean(meta.title, 60)}"`);
  } catch (error) {
    failed.push(slug);
    console.log(`FAILED ${slug}: ${error instanceof Error ? error.message : error}`);
  }
  await pause(600);
}
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\n${ok} downloaded, ${failed.length} failed. Open each image, confirm it fits the concept, then set "verified": true.`);