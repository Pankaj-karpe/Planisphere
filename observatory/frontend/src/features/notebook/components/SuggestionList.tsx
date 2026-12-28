import { Link } from 'react-router-dom';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import type { Suggestion } from '@/features/notebook/types';

export function SuggestionList({ items }: { items: Suggestion[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((s) => (
        <li key={s.id}>
          <SpotlightCard className="h-full space-y-2">
            <h3 className="font-medium">{s.title}</h3>
            <p className="text-sm text-muted">{s.reason}</p>
            <div className="flex flex-wrap gap-3 text-sm">
              <Link to={s.link} className="text-accent underline underline-offset-2">Do it</Link>
              {s.conceptSlug && <Link to={`/rabbit-hole/${s.conceptSlug}`} className="text-muted underline underline-offset-2">Learn why</Link>}
            </div>
          </SpotlightCard>
        </li>
      ))}
    </ul>
  );
}