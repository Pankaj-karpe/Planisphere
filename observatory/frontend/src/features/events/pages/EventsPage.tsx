import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Reveal } from '@/design-system/patterns/Reveal';
import { Button } from '@/design-system/primitives/Button';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { EventCard } from '@/features/events/components/EventCard';
import { useEvents } from '@/features/events/hooks';
import { downloadIcs } from '@/features/events/ics';
import { ApiError } from '@/services/apiClient';
import { useLocationStore } from '@/state/locationStore';

type Filter = 'major' | 'visible' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'major', label: 'Major events' }, { id: 'visible', label: 'Visible from here' }, { id: 'all', label: 'Everything' },
];

export default function EventsPage() {
  const place = useLocationStore((s) => s.place);
  const q = useEvents(place);
  const [filter, setFilter] = useState<Filter>('major');
  const shown = useMemo(() => {
    const all = q.data ?? [];
    if (filter === 'major') return all.filter((e) => e.importance === 'major');
    if (filter === 'visible') return all.filter((e) => e.visibility?.visible);
    return all;
  }, [q.data, filter]);

  if (!place) {
    return <EmptyState title="Choose your location" description="Events are checked against your sky, so set a location first."
      action={<Link to="/tonight" className="text-accent underline underline-offset-4">Set location on Tonight</Link>} />;
  }
  const upcoming = shown.filter((e) => Date.parse(e.start) >= Date.now() - 3_600_000);
  const recent = shown.filter((e) => Date.parse(e.start) < Date.now() - 3_600_000);

  return (
    <div className="space-y-5">
      <Reveal>
        <h1 className="text-2xl font-semibold">Sky events</h1>
        <p className="max-w-2xl text-sm text-muted">
          Computed for the next six months from {place.label ?? 'your location'}: eclipses, supermoons, planet
          oppositions, close conjunctions, meteor showers and more. Each one says whether you can see it from here.
        </p>
      </Reveal>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter" className="flex gap-1 rounded-xl border border-line p-1">
          {FILTERS.map((f) => (
            <Button key={f.id} size="sm" variant={filter === f.id ? 'primary' : 'ghost'} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</Button>
          ))}
        </div>
        <Button size="sm" variant="secondary" disabled={upcoming.length === 0}
          onClick={() => downloadIcs(upcoming, 'observatory-events.ics')}>Add all shown to calendar</Button>
      </div>
      {q.isPending && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}</div>}
      {q.isError && (
        <EmptyState title="Couldn't load events"
          description={q.error instanceof ApiError && q.error.status === 429 ? 'Too many requests. Wait a minute.' : 'The server could not be reached, or the sky data is not ready.'}
          action={<Button onClick={() => void q.refetch()}>Try again</Button>} />
      )}
      {recent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Just happened</h2>
          {recent.map((e) => <EventCard key={e.id} event={e} />)}
        </section>
      )}
      {q.isSuccess && upcoming.length === 0 && <p className="text-sm text-muted">Nothing matches this filter.</p>}
      <ul className="space-y-3">{upcoming.map((e) => <li key={e.id}><EventCard event={e} /></li>)}</ul>
    </div>
  );
}