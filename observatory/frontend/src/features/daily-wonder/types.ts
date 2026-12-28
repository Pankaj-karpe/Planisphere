import type { Label } from '@/types/api';
import { SLUG_RE } from '@/features/rabbit-hole/types';

export type StoryKind = 'nasa' | 'esa' | 'arxiv';
export interface StoryConcept { slug: string; title: string }
export interface Story {
  slug: string; title: string; summary: string; known: string[]; speculated: string[];
  kind: StoryKind; sourceName: string; sourceUrl: string | null; originalTitle: string;
  publishedAt: string; labels: Label[]; preprint: boolean; concepts: StoryConcept[]; objects: string[];
}
export interface StoryPage { items: Story[]; total: number; limit: number; offset: number }

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : '');
const strings = (v: unknown, n: number, max: number): string[] =>
  Array.isArray(v) ? v.slice(0, n).flatMap((s) => (typeof s === 'string' && s.trim() ? [str(s, max)] : [])) : [];
const slugOf = (v: unknown): string | null => (typeof v === 'string' && v.length <= 80 && SLUG_RE.test(v) ? v : null);
const KINDS: readonly string[] = ['nasa', 'esa', 'arxiv'];

export function parseStory(raw: unknown): Story | null {
  if (!isRec(raw)) return null;
  const slug = slugOf(raw.slug);
  const kind = typeof raw.source_kind === 'string' && KINDS.includes(raw.source_kind) ? (raw.source_kind as StoryKind) : null;
  const date = typeof raw.published_at === 'string' ? raw.published_at.slice(0, 40) : '';
  if (!slug || !kind || Number.isNaN(Date.parse(date))) return null;
  const url = typeof raw.source_url === 'string' && raw.source_url.startsWith('https://') && raw.source_url.length <= 500 ? raw.source_url : null;
  return {
    slug, kind, publishedAt: date, sourceUrl: url,
    title: str(raw.title, 160), summary: str(raw.summary, 1200),
    known: strings(raw.known, 3, 220), speculated: strings(raw.speculated, 3, 220),
    sourceName: str(raw.source_name, 80), originalTitle: str(raw.original_title, 300),
    // AI-written unless the server says otherwise: the safe default for this feature
    labels: Array.isArray(raw.labels) && raw.labels.includes('ai_written') ? ['ai_written'] : [],
    preprint: raw.preprint === true || kind === 'arxiv',
    concepts: (Array.isArray(raw.concepts) ? raw.concepts : []).slice(0, 6).flatMap((c): StoryConcept[] => {
      const s = isRec(c) ? slugOf(c.slug) : null;
      return s && isRec(c) ? [{ slug: s, title: str(c.title, 120) || s }] : [];
    }),
    objects: (Array.isArray(raw.objects) ? raw.objects : []).slice(0, 6).flatMap((o) => slugOf(o) ?? []),
  };
}

export function parseStoryPage(raw: unknown): StoryPage {
  if (!isRec(raw)) throw new Error('Bad stories payload');
  const items = (Array.isArray(raw.items) ? raw.items : []).flatMap((i) => parseStory(i) ?? []);
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return { items, total: n(raw.total), limit: n(raw.limit), offset: n(raw.offset) };
}