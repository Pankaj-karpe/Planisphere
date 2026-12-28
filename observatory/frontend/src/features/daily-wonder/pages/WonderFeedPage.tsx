import { useState } from 'react';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Reveal } from '@/design-system/patterns/Reveal';
import { Button } from '@/design-system/primitives/Button';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { StoryCard } from '@/features/daily-wonder/components/StoryCard';
import { useStories } from '@/features/daily-wonder/hooks';
import type { StoryKind } from '@/features/daily-wonder/types';

const FILTERS: { id: StoryKind | null; label: string }[] = [
  { id: null, label: 'All' }, { id: 'nasa', label: 'NASA' }, { id: 'esa', label: 'ESA' }, { id: 'arxiv', label: 'arXiv' },
];

export default function WonderFeedPage() {
  const [kind, setKind] = useState<StoryKind | null>(null);
  const q = useStories(kind);
  const stories = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-5">
      <Reveal>
        <h1 className="text-2xl font-semibold">Daily Wonder</h1>
        <p className="max-w-2xl text-sm text-muted">
          A few fresh stories a day from NASA, ESA and arXiv, rewritten by an AI with a source link and a
          &ldquo;known vs. speculated&rdquo; box. Every summary is labelled AI-written; always check the original.
        </p>
      </Reveal>
      <div role="group" aria-label="Source" className="flex w-fit gap-1 rounded-xl border border-line p-1">
        {FILTERS.map((f) => (
          <Button key={f.label} size="sm" variant={kind === f.id ? 'primary' : 'ghost'} aria-pressed={kind === f.id} onClick={() => setKind(f.id)}>{f.label}</Button>
        ))}
      </div>
      {q.isPending && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>
      )}
      {q.isError && <EmptyState title="Couldn't load stories" description="The server could not be reached." action={<Button onClick={() => void q.refetch()}>Try again</Button>} />}
      {q.isSuccess && stories.length === 0 && (
        <EmptyState title="No stories yet" description="The daily job hasn't run yet. Run `make wonder-run` once, or wait for the 05:30 UTC schedule." />
      )}
      {stories.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stories.map((s, i) => <li key={s.slug}><Reveal delayMs={Math.min(i % 6, 5) * 40} className="h-full"><StoryCard story={s} /></Reveal></li>)}
        </ul>
      )}
      {q.hasNextPage && (
        <div className="text-center"><Button variant="secondary" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? 'Loading…' : 'Load more'}</Button></div>
      )}
    </div>
  );
}