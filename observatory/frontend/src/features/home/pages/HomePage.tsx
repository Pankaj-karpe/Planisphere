import { Link } from 'react-router-dom';
import { RealSkyHero } from '@/engine/particles/RealSkyHero';
import { Badge } from '@/design-system/primitives/Badge';
import { Card } from '@/design-system/primitives/Card';

const STATIONS = [
  { name: 'Tonight', text: 'What is above you right now, and when to look.', live: true },
  { name: 'Objects', text: 'Spin the planets, chart stars and deep-sky objects.', live: true },
  { name: 'Ask the Sky', text: 'An assistant that only states what was computed.', live: false },
  { name: 'Rabbit Hole', text: 'From stars to gravitational waves, step by step.', live: false },
  { name: 'Daily Wonder', text: 'Fresh space news with sources and honest labels.', live: true },
  { name: 'The Lab', text: 'Learn how planets are found in starlight.', live: false },
] as const;

export default function HomePage() {
  return (
    <div className="space-y-16">
      <section className="relative isolate min-h-[34rem] overflow-hidden rounded-3xl border border-line/50 bg-bg/40">
        <RealSkyHero />
        <div className="pointer-events-none relative z-10 flex min-h-[34rem] max-w-xl flex-col justify-center gap-6 p-6 sm:p-12">
          <Badge tone="accent" className="w-fit">Live sky, computed for your location</Badge>
          <h1 className="bg-gradient-to-br from-ink via-ink to-accent bg-clip-text text-5xl font-semibold tracking-tight text-transparent sm:text-6xl">
            Your personal observatory.
          </h1>
          <p className="text-lg text-muted">
            See what is up tonight, understand why it matters, and learn from what you actually see.
          </p>
          <div className="pointer-events-auto flex flex-wrap gap-3">
            <Link to="/tonight" className="inline-flex h-12 items-center rounded-xl bg-accent px-6 text-sm font-medium text-bg shadow-glow transition-transform hover:scale-[1.03]">
              See tonight&rsquo;s sky
            </Link>
            <Link to="/objects" className="inline-flex h-12 items-center rounded-xl border border-line bg-surface/60 px-6 text-sm font-medium backdrop-blur-sm hover:border-accent/60">
              Explore objects
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="stations" className="space-y-4">
        <h2 id="stations" className="text-sm font-semibold uppercase tracking-wide text-muted">Stations</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STATIONS.map((s) => (
            <li key={s.name}>
              <Card className="lift h-full space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium">{s.name}</h3>
                  <Badge tone={s.live ? 'success' : 'neutral'}>{s.live ? 'Live' : 'Coming soon'}</Badge>
                </div>
                <p className="text-sm text-muted">{s.text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}