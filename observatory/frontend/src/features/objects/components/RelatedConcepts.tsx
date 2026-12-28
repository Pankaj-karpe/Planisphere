import { Link } from 'react-router-dom';
import { conceptsForObject } from '@/data/objectConcepts';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { useGraph } from '@/features/rabbit-hole/hooks';

/** "Learn more" links from an object page into the Rabbit Hole concepts that explain it. */
export function RelatedConcepts({ objectSlug }: { objectSlug: string }) {
  const graph = useGraph();
  const slugs = conceptsForObject(objectSlug);
  if (slugs.length === 0) return null;
  const titles = new Map((graph.data?.nodes ?? []).map((n) => [n.slug, n.title] as const));
  return (
    <SpotlightCard className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Learn the science</h2>
      <ul className="space-y-1">
        {slugs.map((s) => (
          <li key={s}><Link to={`/rabbit-hole/${s}`} className="text-sm text-accent underline underline-offset-2">{titles.get(s) ?? s}</Link></li>
        ))}
      </ul>
    </SpotlightCard>
  );
}