import { getConceptMedia } from '@/data/concepts.media';
import { useImageInfo } from '@/hooks/useImageInfo';

/** A real photo for the concept, with credit. Renders nothing if there is no file. */
export function MediaFigure({ slug }: { slug: string }) {
  const media = getConceptMedia(slug);
  const info = useImageInfo(media?.file ?? '/__none__.jpg');
  if (!media || info.status !== 'ok') return null;
  return (
    <figure className="space-y-1">
      <img
        src={media.file} alt={media.title} loading="lazy" decoding="async"
        className="max-h-[420px] w-full rounded-xl border border-line/60 object-cover"
      />
      <figcaption className="text-xs text-muted">
        {media.title} · {media.credit}
        {media.sourceUrl && (
          <> · <a href={media.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">source</a></>
        )}
        {!media.verified && <span className="ml-1 text-warning"> Auto-matched image: it may not show exactly this concept.</span>}
      </figcaption>
    </figure>
  );
}