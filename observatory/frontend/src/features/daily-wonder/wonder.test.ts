import { describe, expect, it } from 'vitest';
import { parseStory, parseStoryPage } from '@/features/daily-wonder/types';

const base = {
  slug: 'webb-sees-galaxy-abc123', title: 'T', summary: 'S', known: ['a'], speculated: [], source_kind: 'nasa',
  source_name: 'NASA', source_url: 'https://www.nasa.gov/x', original_title: 'O', published_at: '2026-12-20T10:00:00Z',
  labels: ['ai_written'], preprint: false, concepts: [{ slug: 'pulsar', title: 'Pulsars' }, { slug: 'Bad Slug', title: 'x' }], objects: ['m31', '../x'],
};

describe('story parsing', () => {
  it('accepts a good story and filters bad tags', () => {
    const s = parseStory(base);
    expect(s?.concepts).toEqual([{ slug: 'pulsar', title: 'Pulsars' }]);
    expect(s?.objects).toEqual(['m31']);
    expect(s?.labels).toEqual(['ai_written']);
  });
  it('never exposes a non-https source link', () => {
    expect(parseStory({ ...base, source_url: 'javascript:alert(1)' })?.sourceUrl).toBeNull();
    expect(parseStory({ ...base, source_url: 'http://x.org' })?.sourceUrl).toBeNull();
  });
  it('treats arXiv as a preprint even if the flag is missing', () => {
    expect(parseStory({ ...base, source_kind: 'arxiv', preprint: undefined })?.preprint).toBe(true);
  });
  it('rejects garbage', () => {
    expect(parseStory({ ...base, source_kind: 'reddit' })).toBeNull();
    expect(parseStory({ ...base, published_at: 'nope' })).toBeNull();
    expect(parseStory('x')).toBeNull();
    expect(parseStoryPage({ items: [base, 5], total: 'x' })).toEqual({ items: [expect.objectContaining({ slug: base.slug })], total: 0, limit: 0, offset: 0 });
  });
});