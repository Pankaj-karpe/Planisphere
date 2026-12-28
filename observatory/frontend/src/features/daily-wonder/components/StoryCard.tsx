import { Link } from 'react-router-dom';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { Badge } from '@/design-system/primitives/Badge';
import { StoryHero } from '@/features/daily-wonder/components/StoryHero';
import { KIND_LABEL, formatDay } from '@/features/daily-wonder/hooks';
import type { Story } from '@/features/daily-wonder/types';

export function StoryCard({ story }: { story: Story }) {
  return (
    <Link to={`/wonder/${story.slug}`} className="block h-full">
      <SpotlightCard className="lift h-full space-y-3">
        <StoryHero slug={story.slug} />
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{KIND_LABEL[story.kind]}</Badge>
          <Badge tone="warning">AI-written summary</Badge>
          <span className="text-xs text-muted">{formatDay(story.publishedAt)}</span>
        </div>
        <h2 className="text-lg font-semibold leading-snug">{story.title}</h2>
        <p className="line-clamp-4 text-sm text-muted">{story.summary}</p>
      </SpotlightCard>
    </Link>
  );
}