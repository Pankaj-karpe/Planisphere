import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Reveal } from '@/design-system/patterns/Reveal';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { Badge } from '@/design-system/primitives/Badge';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { KnownVsSpeculatedBox } from '@/features/daily-wonder/components/KnownVsSpeculatedBox';
import { RelatedNodes } from '@/features/daily-wonder/components/RelatedNodes';
import { SourceLink } from '@/features/daily-wonder/components/SourceLink';
import { StoryHero } from '@/features/daily-wonder/components/StoryHero';
import { KIND_LABEL, formatDay, useRelatedStories, useStory } from '@/features/daily-wonder/hooks';
import { SLUG_RE } from '@/features/rabbit-hole/types';
import { ApiError } from '@/services/apiClient';

function View({ slug }: { slug: string }) {
  const q = useStory(slug);
  const related = useRelatedStories(slug);
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) {
    const missing = q.error instanceof ApiError && q.error.status === 404;
    return <EmptyState title={missing ? 'Story not found' : "Couldn't load this story"} description={missing ? 'It may have been removed.' : 'The server could not be reached.'} action={<Link to="/wonder" className="text-accent underline underline-offset-4">Back to Daily Wonder</Link>} />;
  }
  const s = q.data;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/wonder" className="text-sm text-muted hover:text-ink">← Daily Wonder</Link>
      <Reveal>
        <StoryHero slug={s.slug} className="h-40" />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge tone="accent">{KIND_LABEL[s.kind]}</Badge>
          <Badge tone="warning">AI-written summary</Badge>
          <span className="text-xs text-muted">{formatDay(s.publishedAt)}</span>
        </div>
        <h1 className="mt-2 text-3xl font-semibold leading-tight">{s.title}</h1>
      </Reveal>
      {s.preprint && <p role="note" className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm">This is a preprint: it has not been peer reviewed yet, so its claims are preliminary.</p>}
      <Reveal><SpotlightCard className="space-y-3 p-5"><p className="leading-relaxed">{s.summary}</p><SourceLink story={s} /></SpotlightCard></Reveal>
      <Reveal><KnownVsSpeculatedBox known={s.known} speculated={s.speculated} /></Reveal>
      <Reveal><RelatedNodes story={s} /></Reveal>
      {related.data && related.data.length > 0 && (
        <Reveal>
          <SpotlightCard className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Similar stories</h2>
            <ul className="space-y-1 text-sm">{related.data.map((r) => <li key={r.slug}><Link to={`/wonder/${r.slug}`} className="text-accent underline underline-offset-2">{r.title}</Link></li>)}</ul>
          </SpotlightCard>
        </Reveal>
      )}
    </div>
  );
}

export default function StoryPage() {
  const { slug = '' } = useParams();
  if (!SLUG_RE.test(slug) || slug.length > 80) return <EmptyState title="Invalid story" description="That address isn't a valid story name." />;
  return <View key={slug} slug={slug} />;
}