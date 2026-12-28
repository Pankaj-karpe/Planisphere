import type { CSSProperties } from 'react';
import { cn } from '@/utils/cn';

export type PlanetKind = 'jupiter' | 'saturn' | 'moon';

/** A planet drawn with CSS only: spinning bands, shaded to look round. Decoration. */
export function PlanetOrb({ kind, size, spinSeconds = 70, className }: {
  kind: PlanetKind; size: number; spinSeconds?: number; className?: string;
}) {
  const style = { width: size, height: size, '--size': `${size}px`, '--spin': `${spinSeconds}s` } as CSSProperties;
  return (
    <div aria-hidden className={cn('planet', `planet-${kind}`, className)} style={style}>
      {kind === 'saturn' && <div className="planet-rings planet-rings-back" />}
      <div className="planet-surface" />
      <div className="planet-shade" />
      {kind === 'saturn' && <div className="planet-rings planet-rings-front" />}
    </div>
  );
}