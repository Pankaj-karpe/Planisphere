import type { Story } from '@/features/daily-wonder/types';

export function SourceLink({ story }: { story: Pick<Story, 'sourceUrl' | 'sourceName' | 'originalTitle'> }) {
  if (!story.sourceUrl) return <p className="text-sm text-muted">Source link unavailable.</p>;
  return (
    <p className="text-sm">
      Original: <a href={story.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">{story.originalTitle || 'Read the source'}</a>
      <span className="text-muted"> · {story.sourceName}</span>
    </p>
  );
}