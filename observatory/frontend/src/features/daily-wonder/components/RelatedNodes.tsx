import { Link } from 'react-router-dom';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import type { Story } from '@/features/daily-wonder/types';

export function RelatedNodes({ story }: { story: Pick<Story, 'concepts' | 'objects'> }) {
  if (story.concepts.length === 0 && story.objects.length === 0) return null;
  return (
    <SpotlightCard className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Go deeper</h2>
      <ul className="space-y-1 text-sm">
        {story.concepts.map((c) => (
          <li key={c.slug}><Link to={`/rabbit-hole/${c.slug}`} className="text-accent underline underline-offset-2">{c.title}</Link> <span className="text-muted">concept</span></li>
        ))}
        {story.objects.map((o) => (
          <li key={o}><Link to={`/objects/${o}`} className="text-accent underline underline-offset-2">{o.toUpperCase()}</Link> <span className="text-muted">in the sky</span></li>
        ))}
      </ul>
    </SpotlightCard>
  );
}