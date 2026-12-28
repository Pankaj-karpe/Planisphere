import { describe, expect, it } from 'vitest';
import { canComplete, missingPrerequisites, nodeStates, trustLabel } from '@/features/rabbit-hole/graphHelpers';
import { parseMarkdown } from '@/features/rabbit-hole/markdown';
import { parseConcept, parseGraph, parseProgress, type GraphEdge, type GraphNode } from '@/features/rabbit-hole/types';

const node = (slug: string): GraphNode => ({ slug, title: slug, kind: 'concept', summary: '', level: 1, status: 'draft', arc_order: null });
const nodes = ['a', 'b', 'c'].map(node);
const edges: GraphEdge[] = [
  { from_slug: 'b', to_slug: 'a', type: 'requires' },
  { from_slug: 'c', to_slug: 'b', type: 'requires' },
  { from_slug: 'c', to_slug: 'a', type: 'produces' },
];

describe('prerequisite rules', () => {
  it('blocks completion until prerequisites are done (same rule as the server)', () => {
    expect(canComplete('a', edges, new Set())).toBe(true);
    expect(canComplete('b', edges, new Set())).toBe(false);
    expect(missingPrerequisites('c', edges, new Set(['a']))).toEqual(['b']);
    expect(canComplete('c', edges, new Set(['a', 'b']))).toBe(true);
  });
  it('computes locked / unlocked / completed', () => {
    const s = nodeStates(nodes, edges, new Set(['a']));
    expect(s.get('a')).toBe('completed');
    expect(s.get('b')).toBe('unlocked');
    expect(s.get('c')).toBe('locked');
  });
  it('is AI-written until reviewed', () => {
    expect(trustLabel('draft')).toBe('ai_written');
    expect(trustLabel('reviewed')).toBe('reviewed');
  });
});

describe('payload parsing', () => {
  it('survives a missing body_md and drops non-https sources', () => {
    const c = parseConcept({
      slug: 'gravity', title: 'Gravity', labels: ['ai_written', 'bogus'], body_md: null,
      sources: [{ title: 't', publisher: 'p', url: 'http://x.org' }, { title: 'ok', publisher: 'p', url: 'https://x.org' }],
    });
    expect(c.body_md).toBe('');
    expect(c.has_content).toBe(false);
    expect(c.labels).toEqual(['ai_written']);
    expect(c.sources).toHaveLength(1);
  });
  it('rejects bad slugs and garbage', () => {
    expect(parseGraph({ nodes: [{ slug: 'Bad Slug' }, { slug: 'ok-1' }], edges: [{ from_slug: 'ok-1', to_slug: '../x', type: 'requires' }] }))
      .toEqual({ nodes: [expect.objectContaining({ slug: 'ok-1' })], edges: [] });
    expect(() => parseConcept('nope')).toThrow();
    expect(parseProgress({ completed: ['a', 5, '??'], unlocked: [], total: 'x' })).toEqual({ completed: ['a'], unlocked: [], total: 0 });
  });
});

describe('markdown safety', () => {
  const text = (src: string): string => JSON.stringify(parseMarkdown(src));
  it('keeps raw HTML as literal text', () => {
    const blocks = parseMarkdown('Hello <script>alert(1)</script> <img src=x onerror=1>');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.t).toBe('p');
    expect(text('<script>x</script>')).toContain('<script>');
  });
  it('only links https URLs', () => {
    expect(text('[a](https://example.org)')).toContain('"t":"link"');
    expect(text('[a](javascript:alert(1))')).not.toContain('"t":"link"');
    expect(text('[a](http://example.org)')).not.toContain('"t":"link"');
  });
  it('parses headings and lists', () => {
    const b = parseMarkdown('## Title\n\n- one\n- two\n\n1. first');
    expect(b.map((x) => x.t)).toEqual(['h', 'ul', 'ol']);
  });
});