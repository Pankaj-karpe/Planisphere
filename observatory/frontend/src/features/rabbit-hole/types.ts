import type { Label } from '@/types/api';

export interface GraphNode { slug: string; title: string; kind: string; summary: string; level: number; status: string; arc_order: number | null }
export interface GraphEdge { from_slug: string; to_slug: string; type: string }
export interface GraphData { nodes: GraphNode[]; edges: GraphEdge[] }
export interface PathStep { slug: string; title: string; level: number; summary: string }
export interface PathData { target: string | null; steps: PathStep[] }
export interface ConceptLink { slug: string; title: string }
export interface RelatedLink { slug: string; title: string; relation: string; direction: 'out' | 'in' }
export interface SourceLink { title: string; publisher: string; url: string }
export interface ConceptData {
  slug: string; title: string; kind: string; summary: string; body_md: string; level: number; status: string;
  arc_order: number | null; has_content: boolean; labels: Label[]; reviewed_at: string | null; object_slug: string | null;
  sources: SourceLink[]; prerequisites: ConceptLink[]; unlocks: ConceptLink[]; related: RelatedLink[];
}
export interface ProgressData { completed: string[]; unlocked: string[]; total: number }
export interface SearchHit { slug: string; title: string; summary: string }
export interface ScaleItem {
  slug: string; name: string; diameter_km: number; times_earth: number; approximate: boolean; label: Label | null; note: string | null;
}
export interface ScaleData { items: ScaleItem[]; note: string }

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SEARCH_RE = /^[A-Za-z0-9 .'-]{2,50}$/;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown, max: number, fallback = ''): string => (typeof v === 'string' ? v.slice(0, max) : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const list = (v: unknown, max = 2000): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const slugOf = (v: unknown): string | null => (typeof v === 'string' && v.length <= 80 && SLUG_RE.test(v) ? v : null);
const LABELS: ReadonlySet<string> = new Set(['approximate', 'ai_written', 'unvetted', 'reviewed']);

function link(v: unknown): ConceptLink | null {
  if (!isRec(v)) return null;
  const slug = slugOf(v.slug);
  return slug ? { slug, title: str(v.title, 120, slug) } : null;
}

export function parseGraph(raw: unknown): GraphData {
  if (!isRec(raw)) throw new Error('Bad graph payload');
  const nodes = list(raw.nodes, 500).flatMap((n): GraphNode[] => {
    if (!isRec(n)) return [];
    const slug = slugOf(n.slug);
    if (!slug) return [];
    return [{
      slug, title: str(n.title, 120, slug), kind: str(n.kind, 16, 'concept'), summary: str(n.summary, 400),
      level: Math.min(3, Math.max(1, num(n.level, 1))), status: str(n.status, 16, 'draft'),
      arc_order: typeof n.arc_order === 'number' ? n.arc_order : null,
    }];
  });
  const edges = list(raw.edges, 5000).flatMap((e): GraphEdge[] => {
    if (!isRec(e)) return [];
    const a = slugOf(e.from_slug);
    const b = slugOf(e.to_slug);
    return a && b ? [{ from_slug: a, to_slug: b, type: str(e.type, 16) }] : [];
  });
  return { nodes, edges };
}

export function parsePath(raw: unknown): PathData {
  if (!isRec(raw)) throw new Error('Bad path payload');
  const steps = list(raw.steps, 200).flatMap((s): PathStep[] => {
    if (!isRec(s)) return [];
    const slug = slugOf(s.slug);
    return slug ? [{ slug, title: str(s.title, 120, slug), level: num(s.level, 1), summary: str(s.summary, 400) }] : [];
  });
  return { target: slugOf(raw.target), steps };
}

export function parseConcept(raw: unknown): ConceptData {
  if (!isRec(raw)) throw new Error('Bad concept payload');
  const slug = slugOf(raw.slug);
  if (!slug) throw new Error('Bad concept payload');
  const body = str(raw.body_md, 30_000); // null-safe: a missing body becomes ''
  return {
    slug, title: str(raw.title, 120, slug), kind: str(raw.kind, 16, 'concept'), summary: str(raw.summary, 400),
    body_md: body, level: num(raw.level, 1), status: str(raw.status, 16, 'draft'),
    arc_order: typeof raw.arc_order === 'number' ? raw.arc_order : null,
    has_content: body.trim().length > 0,
    labels: list(raw.labels, 4).filter((l): l is Label => typeof l === 'string' && LABELS.has(l)),
    reviewed_at: typeof raw.reviewed_at === 'string' ? raw.reviewed_at.slice(0, 40) : null,
    object_slug: slugOf(raw.object_slug),
    sources: list(raw.sources, 20).flatMap((s): SourceLink[] => {
      if (!isRec(s) || typeof s.url !== 'string' || !s.url.startsWith('https://') || s.url.length > 500) return [];
      return [{ title: str(s.title, 200), publisher: str(s.publisher, 80), url: s.url }];
    }),
    prerequisites: list(raw.prerequisites, 60).flatMap((x) => link(x) ?? []),
    unlocks: list(raw.unlocks, 60).flatMap((x) => link(x) ?? []),
    related: list(raw.related, 60).flatMap((r): RelatedLink[] => {
      const l = isRec(r) ? link(r) : null;
      if (!l || !isRec(r)) return [];
      return [{ ...l, relation: str(r.relation, 16), direction: r.direction === 'in' ? 'in' : 'out' }];
    }),
  };
}

export function parseProgress(raw: unknown): ProgressData {
  if (!isRec(raw)) throw new Error('Bad progress payload');
  const slugs = (v: unknown): string[] => list(v, 500).flatMap((s) => slugOf(s) ?? []);
  return { completed: slugs(raw.completed), unlocked: slugs(raw.unlocked), total: num(raw.total) };
}

export function parseSearch(raw: unknown): SearchHit[] {
  return list(raw, 50).flatMap((h): SearchHit[] => {
    if (!isRec(h)) return [];
    const slug = slugOf(h.slug);
    return slug ? [{ slug, title: str(h.title, 120, slug), summary: str(h.summary, 400) }] : [];
  });
}

export function parseScale(raw: unknown): ScaleData {
  if (!isRec(raw)) throw new Error('Bad scale payload');
  const items = list(raw.items, 50).flatMap((i): ScaleItem[] => {
    if (!isRec(i)) return [];
    const slug = slugOf(i.slug);
    const km = num(i.diameter_km, -1);
    if (!slug || km <= 0) return [];
    return [{
      slug, name: str(i.name, 80, slug), diameter_km: km, times_earth: num(i.times_earth),
      approximate: i.approximate === true,
      label: typeof i.label === 'string' && LABELS.has(i.label) ? (i.label as Label) : null,
      note: typeof i.note === 'string' ? i.note.slice(0, 300) : null,
    }];
  });
  return { items, note: str(raw.note, 300) };
}