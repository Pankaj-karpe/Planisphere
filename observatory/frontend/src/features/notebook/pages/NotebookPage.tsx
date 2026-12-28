import { Link } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Reveal } from '@/design-system/patterns/Reveal';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { Badge } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { SuggestionList } from '@/features/notebook/components/SuggestionList';
import { formatWhen } from '@/features/notebook/format';
import { useLogs, useProfile } from '@/features/notebook/hooks';
import { KIND_TEXT } from '@/features/notebook/types';

export default function NotebookPage() {
  const logs = useLogs();
  const profile = useProfile();
  const entries = logs.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="space-y-6">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-semibold">Field Notebook</h1><p className="text-sm text-muted">Your observations, with the sky conditions recorded for you.</p></div>
          <div className="flex gap-2">
            <Link to="/notebook/profile" className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm">My learning profile</Link>
            <Link to="/notebook/new" className="inline-flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-medium text-bg">New observation</Link>
          </div>
        </div>
      </Reveal>
      {profile.data && profile.data.suggestions.length > 0 && (
        <section className="space-y-2"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">What to observe next</h2><SuggestionList items={profile.data.suggestions} /></section>
      )}
      {logs.isPending && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {logs.isError && <EmptyState title="Couldn't load your notebook" description="The server could not be reached." action={<Button onClick={() => void logs.refetch()}>Try again</Button>} />}
      {logs.isSuccess && entries.length === 0 && <EmptyState title="No observations yet" description="Log what you saw tonight: even the Moon counts." action={<Link to="/notebook/new" className="text-accent underline underline-offset-4">Log your first observation</Link>} />}
      <ul className="space-y-3">
        {entries.map((e) => (
          <li key={e.id}>
            <Link to={`/notebook/${e.id}`} className="block">
              <SpotlightCard className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{e.objectName}</span><span className="text-xs text-muted">{formatWhen(e.observedAt)}</span></div>
                <div className="flex flex-wrap gap-2">
                  {e.equipment && <Badge>{KIND_TEXT[e.equipment.kind]}</Badge>}
                  {e.conditions.moonPhase && <Badge>{e.conditions.moonPhase}</Badge>}
                  {e.seeing !== null && <Badge tone="accent">Seeing {e.seeing}/5</Badge>}
                </div>
                {e.notes && <p className="line-clamp-2 text-sm text-muted">{e.notes}</p>}
              </SpotlightCard>
            </Link>
          </li>
        ))}
      </ul>
      {logs.hasNextPage && <div className="text-center"><Button variant="secondary" disabled={logs.isFetchingNextPage} onClick={() => void logs.fetchNextPage()}>Load more</Button></div>}
    </div>
  );
}