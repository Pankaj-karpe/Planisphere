import { useState } from 'react';
import { getConceptMedia } from '@/data/concepts.media';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { useImageInfo } from '@/hooks/useImageInfo';
import { ProceduralStage } from '@/features/rabbit-hole/stages/ProceduralStage';

/** Real remnant photo with slow expansion and filament-shimmer layers (illustrative motion). */
export default function SupernovaStage({ slug, title }: { slug: string; title: string }) {
  const media = getConceptMedia(slug) ?? getConceptMedia('supernova-remnant');
  const info = useImageInfo(media?.file ?? '/__none__.jpg');
  const [motion, setMotion] = useState(true);

  if (!media || info.status === 'error') {
    return (
      <div className="space-y-2">
        <ProceduralStage mode="remnant" slug={slug} title={title} />
        <p className="text-xs text-muted">
          No remnant photo found. Save one at <code>public{media?.file ?? '/images/concepts/supernova-remnant.jpg'}</code> or run <code>npm run media</code>.
        </p>
      </div>
    );
  }
  return (
    <Card className="space-y-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">A real remnant</h2>
        <Button size="sm" variant="secondary" aria-pressed={motion} onClick={() => setMotion((m) => !m)}>
          {motion ? 'Pause motion' : 'Animate'}
        </Button>
      </div>
      <div className="relative h-[320px] overflow-hidden rounded-xl border border-line/60 bg-bg sm:h-[420px]">
        <img src={media.file} alt={media.title} decoding="async" className={`absolute inset-0 h-full w-full object-cover ${motion ? 'sn-breathe' : ''}`} />
        <img src={media.file} alt="" aria-hidden decoding="async" className={`absolute inset-0 h-full w-full object-cover ${motion ? 'sn-drift' : 'opacity-0'}`} />
      </div>
      <p className="text-xs text-muted">
        Image: {media.credit}
        {media.sourceUrl && <> · <a href={media.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">source</a></>}
        {!media.verified && <span className="text-warning"> Confirm the exact credit and licence for your file.</span>}
      </p>
      <p className="text-[11px] text-muted">The slow motion is illustrative. Real remnants expand over centuries, far too slowly to see.</p>
    </Card>
  );
}