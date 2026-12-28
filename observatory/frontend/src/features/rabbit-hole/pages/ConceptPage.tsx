import { Link, useParams } from 'react-router-dom';
import { Reveal } from '@/design-system/patterns/Reveal';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { ProgressControls } from '@/features/rabbit-hole/components/ProgressControls';
import { TrustBadge } from '@/features/rabbit-hole/components/TrustBadge';
import { useConcept, useProgressState } from '@/features/rabbit-hole/hooks';
import { SafeMarkdown } from '@/features/rabbit-hole/SafeMarkdown';
import { ConceptStage } from '@/features/rabbit-hole/stages/ConceptStage';
import { MediaFigure } from '@/features/rabbit-hole/stages/MediaFigure';
import { SLUG_RE, type RelatedLink } from '@/features/rabbit-hole/types';
import { ApiError } from '@/services/apiClient';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;

function relationText(r: RelatedLink): string {
  const out = r.direction === 'out';
  switch (r.relation) {
    case 'produces': return out ? 'produces' : 'is produced by';
    case 'stage_of': return out ? 'is a stage of' : 'has the stage';
    case 'orbits': return out ? 'orbits' : 'is orbited by';
    default: return r.relation;
  }
}

function ConceptView({ slug }: { slug: string }) {
  const query = useConcept(slug);
  const progress = useProgressState();

  if (query.isPending) return <Skeleton className="h-[70dvh]" />;
  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <EmptyState
        title={missing ? 'Concept not found' : "Couldn't load this concept"}
        description={missing ? 'It is not in the map.' : 'The server could not be reached.'}
        action={<Link to="/rabbit-hole" className="text-accent underline underline-offset-4">Back to the map</Link>}
      />
    );
  }
  const c = query.data;
  const locked = progress.signedIn && c.prerequisites.some((p) => !progress.completed.has(p.slug));

  return (
    <div className="space-y-6">
      <Link to="/rabbit-hole" className="text-sm text-muted hover:text-ink">← Rabbit Hole</Link>
      <Reveal>
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{LEVELS[c.level - 1] ?? 'Beginner'}</Badge>
            <Badge>{c.kind}</Badge>
            <TrustBadge labels={c.labels} hasContent={c.has_content} />
          </div>
          <h1 className="text-3xl font-semibold">{c.title}</h1>
          <p className="max-w-2xl text-muted">{c.summary}</p>
          <ProgressControls slug={c.slug} prerequisites={c.prerequisites} completed={progress.completed} signedIn={progress.signedIn} />
          {locked && <p className="text-xs text-muted">You can read this page now; completing it unlocks once the prerequisites are done.</p>}
        </header>
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Reveal><ConceptStage slug={c.slug} title={c.title} /></Reveal>
          <Reveal><MediaFigure slug={c.slug} /></Reveal>
          <Reveal>
            <SpotlightCard className="p-5">
              {c.has_content ? (
                <SafeMarkdown source={c.body_md} />
              ) : (
                <p className="text-sm text-muted">No written page yet. The summary above is all there is so far.</p>
              )}
              {c.has_content && !c.labels.includes('reviewed') && (
                <p className="mt-4 text-xs text-warning">AI-written and not yet reviewed against the sources below. Check the sources before relying on details.</p>
              )}
            </SpotlightCard>
          </Reveal>
        </div>

        <aside className="space-y-4">
          <Reveal delayMs={80}>
            <SpotlightCard className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Learn first</h2>
              {c.prerequisites.length === 0 ? <p className="text-sm text-muted">Nothing: a good place to start.</p> : (
                <ul className="space-y-1">
                  {c.prerequisites.map((p) => (
                    <li key={p.slug} className="flex items-center justify-between gap-2 text-sm">
                      <Link to={`/rabbit-hole/${p.slug}`} className="text-accent underline underline-offset-2">{p.title}</Link>
                      {progress.completed.has(p.slug) && <Badge tone="success">done</Badge>}
                    </li>
                  ))}
                </ul>
              )}
              <Link to={`/rabbit-hole/paths/${c.slug}`} className="inline-block pt-1 text-sm text-muted underline underline-offset-2">Show the full learning path</Link>
            </SpotlightCard>
          </Reveal>
          {c.unlocks.length > 0 && (
            <Reveal delayMs={120}>
              <SpotlightCard className="space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Unlocks</h2>
                <ul className="space-y-1">{c.unlocks.map((u) => <li key={u.slug}><Link to={`/rabbit-hole/${u.slug}`} className="text-sm text-accent underline underline-offset-2">{u.title}</Link></li>)}</ul>
              </SpotlightCard>
            </Reveal>
          )}
          {c.related.length > 0 && (
            <Reveal delayMs={160}>
              <SpotlightCard className="space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Related</h2>
                <ul className="space-y-1 text-sm">
                  {c.related.map((r) => (
                    <li key={`${r.slug}-${r.relation}-${r.direction}`}>
                      <span className="text-muted">{relationText(r)} </span>
                      <Link to={`/rabbit-hole/${r.slug}`} className="text-accent underline underline-offset-2">{r.title}</Link>
                    </li>
                  ))}
                </ul>
              </SpotlightCard>
            </Reveal>
          )}
          {c.object_slug && (
            <Reveal delayMs={200}>
              <SpotlightCard className="space-y-1">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">See it in the sky</h2>
                <Link to={`/objects/${c.object_slug}`} className="text-sm text-accent underline underline-offset-2">Open the catalog object</Link>
              </SpotlightCard>
            </Reveal>
          )}
          <Reveal delayMs={240}>
            <SpotlightCard className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Sources</h2>
              {c.sources.length === 0 ? <p className="text-sm text-muted">No sources listed.</p> : (
                <ul className="space-y-1 text-sm">
                  {c.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">{s.title}</a>
                      <span className="text-muted"> · {s.publisher}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-muted">Links go to each publisher&rsquo;s site. Check the exact page that supports a claim.</p>
            </SpotlightCard>
          </Reveal>
        </aside>
      </div>
    </div>
  );
}

export default function ConceptPage() {
  const { slug = '' } = useParams();
  if (!SLUG_RE.test(slug) || slug.length > 80) {
    return <EmptyState title="Invalid concept" description="That address isn't a valid concept name." />;
  }
  return <ConceptView key={slug} slug={slug} />;
}