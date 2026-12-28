import { stageFor } from '@/data/conceptStages';
import GravityStage from '@/features/rabbit-hole/stages/GravityStage';
import LightStage from '@/features/rabbit-hole/stages/LightStage';
import { ProceduralStage } from '@/features/rabbit-hole/stages/ProceduralStage';
import SupernovaStage from '@/features/rabbit-hole/stages/SupernovaStage';

/** Picks the interactive visual for a concept. Every seeded concept has one. */
export function ConceptStage({ slug, title }: { slug: string; title: string }) {
  const spec = stageFor(slug);
  if (!spec) return null;
  switch (spec.kind) {
    case 'gravity': return <GravityStage key={`${slug}-${spec.preset}`} preset={spec.preset} />;
    case 'light': return <LightStage />;
    case 'supernova': return <SupernovaStage slug={slug} title={title} />;
    case 'proc': return <ProceduralStage key={slug} mode={spec.mode} slug={slug} title={title} />;
  }
}