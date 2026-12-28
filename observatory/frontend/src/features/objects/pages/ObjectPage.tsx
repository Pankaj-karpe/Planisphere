import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { OBJECT_IMAGES, TEXTURE_ASSETS } from '@/data/assetManifest';import { SOLAR_BODIES, isSolarBodyId, type SolarBodyId } from '@/data/solarSystem';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { formatDec, formatRa } from '@/engine/core/astroMath';
import { PlanetViewer } from '@/engine/solar-system/PlanetViewer';
import { SLUG_PATTERN, getObject } from '@/features/objects/api';
import { FinderChart } from '@/features/objects/components/FinderChart';
import { useTonight } from '@/features/tonight/hooks/useTonight';
import { ApiError } from '@/services/apiClient';
import { useLocationStore } from '@/state/locationStore';
import { useSettingsStore } from '@/state/settingsStore';
import type { SkyTarget } from '@/types/sky';
import { EQUIPMENT_LABEL, compassDirection } from '@/utils/astro';
import { formatAngle, formatClock, formatMagnitude } from '@/utils/format';
import { bodyEquatorial } from '@/engine/core/ephemeris';
import { useSkyTime } from '@/hooks/useSkyTime';
import { RelatedConcepts } from '@/features/objects/components/RelatedConcepts';
import { ObjectViewer } from '@/engine/object-viewer/ObjectViewer';


function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

function TonightBadge({ slug }: { slug: string }) {
  const place = useLocationStore((s) => s.place);
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const tonight = useTonight(place);
  if (!place) {
    return <p className="text-sm text-muted"><Link to="/tonight" className="text-accent underline underline-offset-4">Set your location</Link> to see tonight&rsquo;s visibility.</p>;
  }
  if (tonight.isPending) return <Skeleton className="h-16" />;
  if (!tonight.data) return <p className="text-sm text-muted">Tonight&rsquo;s visibility is unavailable right now.</p>;
  const hit: SkyTarget | undefined = [...tonight.data.planets, ...tonight.data.deep_sky].find((t) => t.slug === slug);
  if (!hit) return <p className="text-sm text-muted">Not well placed for your location tonight.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Best at {formatClock(hit.best_time, hour12)}, toward {compassDirection(hit.azimuth_deg)}, {formatAngle(hit.altitude_deg)} above the horizon.
      </p>
      <div className="flex flex-wrap gap-2">
        <Badge tone="accent">{EQUIPMENT_LABEL[hit.equipment]}</Badge>
        {hit.moon_interference && <Badge tone="warning">Moon glare</Badge>}
      </div>
    </div>
  );
}


function LivePosition({ id }: { id: SolarBodyId }) {
  const time = useSkyTime(60_000);
  const eph = SOLAR_BODIES[id].ephemerisId;
  if (eph === null) return null;
  const eq = bodyEquatorial(eph, time.getTime());
  const distance =
    id === 'moon'
      ? `${Math.round(eq.dist * 6371).toLocaleString()} km from Earth`
      : `${eq.dist.toFixed(2)} AU from Earth`;
  return (
    <Card className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Right now (computed)</h2>
      <dl className="grid grid-cols-2 gap-4">
        <Fact label="Right ascension" value={formatRa(eq.ra)} />
        <Fact label="Declination" value={formatDec(eq.dec)} />
        <Fact label="Distance" value={distance} />
      </dl>
    </Card>
  );
}


function SolarBodyView({ id }: { id: SolarBodyId }) {
  const body = SOLAR_BODIES[id];
  const [auto, setAuto] = useState(true);
  const [source, setSource] = useState<'file' | 'procedural' | null>(null);
  const asset = TEXTURE_ASSETS[id];
  return (
    <div className="space-y-6">
      <Link to="/objects" className="text-sm text-muted hover:text-ink">← All objects</Link>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-line/60 bg-bg/60">
            <PlanetViewer bodyId={id} autoRotate={auto} onTextureSource={setSource} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="secondary" aria-pressed={auto} onClick={() => setAuto((v) => !v)}>
              Auto-rotate: {auto ? 'on' : 'off'}
            </Button>
            <p className="text-xs text-muted">
              {source === 'file' ? `Texture: ${asset.credit}` : source === 'procedural' ? 'Illustrative generated surface (add the texture file for the real one).' : 'Loading texture…'}
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <Badge tone="accent">{body.type}</Badge>
            <h1 className="text-3xl font-semibold">{body.name}</h1>
            <p className="text-muted">{body.blurb}</p>
          </div>
          <Card>
            <dl className="grid grid-cols-2 gap-4">
              <Fact label="Diameter" value={body.diameter} />
              <Fact label="Distance" value={body.distance} />
              <Fact label="Rotation" value={body.rotation} />
              <Fact label="Orbit" value={body.orbit} />
            </dl>
          </Card>
          <LivePosition id={id} />
          {body.ephemerisId !== null && body.id !== 'sun' && (
            <Card className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Tonight</h2>
              <TonightBadge slug={id} />
              <RelatedConcepts objectSlug={id} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function CatalogObjectView({ slug }: { slug: string }) {
  const query = useQuery({
    queryKey: ['objects', 'one', slug],
    queryFn: ({ signal }) => getObject(slug, signal),
    retry: false,
  });

  if (query.isPending) return <Skeleton className="h-96" />;
  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <EmptyState
        title={missing ? 'Object not found' : "Couldn't load this object"}
        description={missing ? 'It is not in the catalog.' : 'The catalog could not be reached.'}
        action={<Link to="/objects" className="text-accent underline underline-offset-4">Back to search</Link>}
      />
    );
  }

  const o = query.data;
  const image = OBJECT_IMAGES[slug];
  const hasCoords = o.ra_deg !== null && o.dec_deg !== null;
  return (
    <div className="space-y-6">
      <Link to="/objects" className="text-sm text-muted hover:text-ink">← All objects</Link>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {image && (
  <ObjectViewer src={image.file} alt={`Photograph of ${o.name}`} credit={image.credit} />
)}
          {hasCoords && <Card><FinderChart ra={o.ra_deg as number} dec={o.dec_deg as number} label={o.name} /></Card>}
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <Badge tone="accent">{o.object_type.replace('_', ' ')}</Badge>
            <h1 className="text-3xl font-semibold">{o.name}</h1>
          </div>
          <Card>
            <dl className="grid grid-cols-2 gap-4">
              <Fact label="Right ascension" value={o.ra_deg !== null ? formatRa(o.ra_deg) : '—'} />
              <Fact label="Declination" value={o.dec_deg !== null ? formatDec(o.dec_deg) : '—'} />
              <Fact label="Magnitude" value={formatMagnitude(o.magnitude)} />
              <Fact label="Constellation" value={o.constellation ?? '—'} />
            </dl>
            {o.source && <p className="mt-3 text-xs text-muted">Catalog source: {o.source}</p>}
          </Card>
          <Card className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Tonight</h2>
            <TonightBadge slug={o.slug} />
            <RelatedConcepts objectSlug={o.slug} />
          </Card>
        </div>
      </div>
    </div>
  );
}



export default function ObjectPage() {
  const { slug = '' } = useParams();
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) {
    return <EmptyState title="Invalid object" description="That address isn't a valid object name." />;
  }
  if (isSolarBodyId(slug)) return <SolarBodyView key={slug} id={slug} />;
  return <CatalogObjectView key={slug} slug={slug} />;
}