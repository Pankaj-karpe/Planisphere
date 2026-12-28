import generated from '@/data/concepts.media.generated.json';

export interface ConceptMedia {
  file: string; // served from /public, same-origin only (the CSP blocks other hosts)
  title: string;
  credit: string;
  license: string;
  sourceUrl: string | null;
  verified: boolean; // false = auto-matched by the script, not checked by a person
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : '');

function load(raw: unknown): Map<string, ConceptMedia> {
  const out = new Map<string, ConceptMedia>();
  const items = isRec(raw) && isRec(raw.items) ? raw.items : {};
  for (const [slug, v] of Object.entries(items)) {
    if (!isRec(v) || typeof v.file !== 'string' || !/^\/images\/concepts\/[a-z0-9-]+\.(jpg|png)$/.test(v.file)) continue;
    const src = typeof v.sourceUrl === 'string' && v.sourceUrl.startsWith('https://') ? v.sourceUrl.slice(0, 500) : null;
    out.set(slug, {
      file: v.file, title: text(v.title, 200) || slug, credit: text(v.credit, 200), license: text(v.license, 200),
      sourceUrl: src, verified: v.verified === true,
    });
  }
  return out;
}

const MEDIA = load(generated);

export const getConceptMedia = (slug: string): ConceptMedia | undefined => MEDIA.get(slug);