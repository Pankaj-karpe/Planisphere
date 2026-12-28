import { Button } from '@/design-system/primitives/Button';
import { EmptyState } from '@/design-system/patterns/EmptyState';

/** Shown when a page fails to load. Deliberately shows no technical details. */
export function RouteError() {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <EmptyState
        title="This page couldn't load"
        description="Try reloading. If it keeps happening, come back a little later."
        action={<Button onClick={() => window.location.reload()}>Reload</Button>}
      />
    </div>
  );
}