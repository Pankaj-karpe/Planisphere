import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Reveal } from '@/design-system/patterns/Reveal';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { fetchArc, fetchPath } from '@/features/rabbit-hole/api';
import { useProgressState } from '@/features/rabbit-hole/hooks';
import { SLUG_RE } from '@/features/rabbit-hole/types';

export default function LearningPathPage() {
  const { slug = '' } = useParams();
  const valid = SLUG_RE.test(slug) && slug.length <= 80;
  const isArc = slug === 'arc';
  const progress = useProgressState();
  const path = useQuery({
    queryKey: ['rh', 'path', slug],
    queryFn: ({ signal }) => (isArc ? fetchArc(signal) : fetchPath(slug, signal)),
    enabled: valid,
    staleTime: 5 * 60_000,
  });

  if (!valid) return <EmptyState title="Invalid path" description="That address isn't a valid concept name." />;
  if (path.isPending) return <Skeleton className="h-96" />;
  if (path.isError) {
    return <EmptyState title="Couldn't load this path" description="It may not exist, or the server could not be reached." action={<Link to="/rabbit-hole" className="text-accent underline underline-offset-4">Back to the map</Link>} />;
  }
  const steps = path.data.steps;
  const done = steps.filter((s) => progress.completed.has(s.slug)).length;
  const nextIndex = steps.findIndex((s) => !progress.completed.has(s.slug));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/rabbit-hole" className="text-sm text-muted hover:text-ink">← Rabbit Hole</Link>
      <Reveal>
        <h1 className="text-2xl font-semibold">{isArc ? 'The full story arc' : `Learning path to ${steps[steps.length - 1]?.title ?? slug}`}</h1>
        <p className="text-sm text-muted">{steps.length} steps in a valid reading order: every concept comes after the ones it needs.</p>
        {progress.signedIn && (
          <div className="mt-3 space-y-1">
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
              <div className="h-full bg-success transition-all" style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} />
            </div>
            <p className="text-xs tabular-nums text-muted">{done} of {steps.length} completed</p>
          </div>
        )}
      </Reveal>
      <ol className="space-y-3">
        {steps.map((s, i) => {
          const isDone = progress.completed.has(s.slug);
          return (
            <li key={s.slug}>
              <Reveal delayMs={Math.min(i, 6) * 40}>
                <Link to={`/rabbit-hole/${s.slug}`} className="block">
                  <SpotlightCard className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-xs tabular-nums">{isDone ? '✓' : i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{s.title}</span>
                        {isDone && <Badge tone="success">done</Badge>}
                        {progress.signedIn && i === nextIndex && <Badge tone="accent">next</Badge>}
                      </span>
                      <span className="block text-sm text-muted">{s.summary}</span>
                    </span>
                  </SpotlightCard>
                </Link>
              </Reveal>
            </li>
          );
        })}
      </ol>
    </div>
  );
}