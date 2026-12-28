import { lazy, Suspense, useMemo, useState } from 'react';
import { ApproximateLabel } from '@/design-system/patterns/ApproximateLabel';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { ConditionsStrip } from '@/features/tonight/components/ConditionsStrip';
import { LocationPicker } from '@/features/tonight/components/LocationPicker';
import { TargetCard } from '@/features/tonight/components/TargetCard';
import { Timeline } from '@/features/tonight/components/Timeline';
import { useTonight } from '@/features/tonight/hooks/useTonight';
import { ApiError } from '@/services/apiClient';
import { useLocationStore } from '@/state/locationStore';
import { useSettingsStore } from '@/state/settingsStore';
import type { Equipment } from '@/types/sky';
import { EQUIPMENT_LABEL } from '@/utils/astro';
import { formatClock } from '@/utils/format';

const SkyDomePanel = lazy(() => import('@/features/tonight/components/SkyDomePanel'));
type Filter = 'all' | Equipment;
const FILTERS: Filter[] = ['all', 'naked_eye', 'binoculars', 'telescope'];

export default function TonightPage() {
  const place = useLocationStore((s) => s.place);
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<'timeline' | 'dome'>('timeline');
  const [filter, setFilter] = useState<Filter>('all');
  const tonight = useTonight(place);
  const data = tonight.data;
  const deepSky = useMemo(
    () => (data ? data.deep_sky.filter((t) => filter === 'all' || t.equipment === filter) : []),
    [data, filter],
  );

  if (!place || editing) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-2xl font-semibold">Where are you observing from?</h1>
        <LocationPicker onDone={() => setEditing(false)} />
      </div>
    );
  }

  const errorText =
    tonight.error instanceof ApiError
      ? tonight.error.status === 503 ? 'The sky data is not ready on the server yet.'
        : tonight.error.status === 429 ? 'Too many requests. Wait a minute and try again.'
          : tonight.error.message
      : 'Something went wrong.';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Tonight</h1>
          <p className="text-sm text-muted">
            {place.label ?? 'Your location'} · {place.lat.toFixed(2)}, {place.lon.toFixed(2)}
            {data && ` · night of ${data.date}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="View" className="flex gap-1 rounded-xl border border-line p-1">
            <Button size="sm" variant={view === 'timeline' ? 'primary' : 'ghost'} aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>Timeline</Button>
            <Button size="sm" variant={view === 'dome' ? 'primary' : 'ghost'} aria-pressed={view === 'dome'} onClick={() => setView('dome')}>Sky dome</Button>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Change location</Button>
        </div>
      </div>

      {tonight.isPending && (
        <div className="space-y-3" aria-busy>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      )}

      {tonight.isError && (
        <EmptyState
          title="Couldn't load tonight's sky"
          description={errorText}
          action={<Button onClick={() => void tonight.refetch()}>Try again</Button>}
        />
      )}

      {data && (
        <>
          <ConditionsStrip data={data} />

          {view === 'dome' ? (
            <Suspense fallback={<Skeleton className="h-[72dvh] min-h-[420px]" />}>
              <SkyDomePanel place={place} deepSky={data.deep_sky} />
            </Suspense>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
              <Card className="h-fit space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Timeline</h2>
                <Timeline items={data.timeline} />
              </Card>

              <div className="space-y-8">
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Planets</h2>
                  {data.planets.length === 0 ? (
                    <p className="text-sm text-muted">No planets are well placed tonight.</p>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {data.planets.map((t) => <li key={t.slug}><TargetCard target={t} /></li>)}
                    </ul>
                  )}
                </section>

                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Deep sky</h2>
                    <div role="group" aria-label="Equipment filter" className="flex flex-wrap gap-1">
                      {FILTERS.map((f) => (
                        <Button key={f} size="sm" variant={filter === f ? 'primary' : 'ghost'} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                          {f === 'all' ? 'All' : EQUIPMENT_LABEL[f]}
                        </Button>
                      ))}
                    </div>
                  </div>
                  {data.dark_window === null ? (
                    <p className="text-sm text-muted">Deep-sky targets need a dark sky, which this location doesn&rsquo;t get tonight.</p>
                  ) : deepSky.length === 0 ? (
                    <p className="text-sm text-muted">Nothing matches this filter.</p>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {deepSky.map((t) => <li key={t.slug}><TargetCard target={t} /></li>)}
                    </ul>
                  )}
                </section>

                {data.meteor_showers.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Meteor showers</h2>
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {data.meteor_showers.map((m) => (
                        <li key={m.slug}>
                          <Card className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-medium">{m.name}</h3>
                              <Badge tone="warning">Active</Badge>
                            </div>
                            <p className="text-sm text-muted">
                              Best around {formatClock(m.best_time, hour12)}, radiant {Math.round(m.radiant_altitude_deg)}° up.
                              {m.estimated_per_hour !== null && ` Up to ~${m.estimated_per_hour} per hour at best.`}
                            </p>
                            <ApproximateLabel label={m.label} />
                          </Card>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}