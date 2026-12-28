import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SOLAR_BODIES, SOLAR_BODY_IDS } from '@/data/solarSystem';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Card } from '@/design-system/primitives/Card';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { BodyThumb } from '@/features/objects/components/BodyThumb';
import { SEARCH_PATTERN, searchObjects } from '@/features/objects/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { ApiError } from '@/services/apiClient';
import { formatMagnitude } from '@/utils/format';

export default function CatalogBrowsePage() {
  const [text, setText] = useState('');
  const query = useDebouncedValue(text.trim(), 300);
  const valid = SEARCH_PATTERN.test(query);

  const bodies = useMemo(() => {
    const q = query.toLowerCase();
    return SOLAR_BODY_IDS.map((id) => SOLAR_BODIES[id]).filter((b) => !q || b.name.toLowerCase().includes(q));
  }, [query]);

  const results = useQuery({
    queryKey: ['objects', 'search', query],
    queryFn: ({ signal }) => searchObjects(query, 30, signal),
    enabled: valid,
  });

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Objects</h1>
        <label className="block">
          <span className="sr-only">Search objects</span>
          <input
            type="search"
            value={text}
            maxLength={50}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search: Jupiter, Sirius, M31, Orion…"
            className="h-12 w-full max-w-xl rounded-xl border border-line bg-surface-2 px-4 text-sm text-ink placeholder:text-muted"
          />
        </label>
        {query !== '' && !valid && (
          <p role="alert" className="text-sm text-warning">Use 2–50 letters, numbers, spaces, dots, apostrophes or hyphens.</p>
        )}
      </div>

      {bodies.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Solar system</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {bodies.map((b) => (
              <li key={b.id}>
                <Link to={`/objects/${b.id}`} className="block rounded-2xl">
                  <Card className="lift flex h-full flex-col items-center gap-3 text-center">
                    <BodyThumb body={b} size={64} />
                    <div>
                      <p className="font-medium">{b.name}</p>
                      <p className="text-xs text-muted">{b.type}</p>
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Stars, nebulae, galaxies</h2>
        {!valid && <p className="text-sm text-muted">Type at least two characters to search the catalog of about 13,000 objects.</p>}
        {valid && results.isPending && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        )}
        {valid && results.isError && (
          <EmptyState
            title="Search failed"
            description={results.error instanceof ApiError && results.error.status === 429 ? 'Too many searches. Wait a minute.' : 'The catalog could not be reached.'}
          />
        )}
        {valid && results.data && results.data.length === 0 && <p className="text-sm text-muted">No catalog objects match “{query}”.</p>}
        {results.data && results.data.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.data.map((o) => (
              <li key={o.slug}>
                <Link to={`/objects/${o.slug}`} className="block rounded-2xl">
                  <Card className="lift space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{o.name}</p>
                      <Badge>{o.object_type.replace('_', ' ')}</Badge>
                    </div>
                    <p className="text-xs text-muted">
                      Magnitude {formatMagnitude(o.magnitude)}{o.constellation ? ` · ${o.constellation}` : ''}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}