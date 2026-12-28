import { Link } from 'react-router-dom';
import { ScaleUniverse } from '@/engine/scale-universe/ScaleUniverse';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Button } from '@/design-system/primitives/Button';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { useScale } from '@/features/rabbit-hole/hooks';

export default function ScaleToolPage() {
  const scale = useScale();
  if (scale.isPending) return <Skeleton className="h-[520px]" />;
  if (scale.isError) {
    return <EmptyState title="Couldn't load the scale data" description="The server could not be reached." action={<Button onClick={() => void scale.refetch()}>Try again</Button>} />;
  }
  return (
    <div className="space-y-4">
      <Link to="/rabbit-hole" className="text-sm text-muted hover:text-ink">← Rabbit Hole</Link>
      <div>
        <h1 className="text-2xl font-semibold">How big is it?</h1>
        <p className="text-sm text-muted">Zoom from planets to a hypergiant star. {scale.data.note}</p>
      </div>
      <ScaleUniverse items={scale.data.items} />
    </div>
  );
}