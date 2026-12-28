import type { CSSProperties } from 'react';
import { TEXTURE_ASSETS } from '@/data/assetManifest';
import type { SolarBody } from '@/data/solarSystem';
import { useImageInfo } from '@/hooks/useImageInfo';

/** A small spinning sphere that uses the real texture when the file exists. */
export function BodyThumb({ body, size = 48 }: { body: SolarBody; size?: number }) {
  const url = TEXTURE_ASSETS[body.id].file;
  const real = useImageInfo(url).status === 'ok';
  const sphere: CSSProperties = real
    ? {
        backgroundImage: `url(${url})`,
        backgroundSize: `${size * 2}px ${size}px`,
        backgroundRepeat: 'repeat-x',
        ['--w' as string]: `${size * 2}px`,
      }
    : { background: `radial-gradient(circle at 30% 30%, rgb(255 255 255 / 0.45), ${body.color} 45%, #000 120%)` };
  return (
    <span
      aria-hidden
      className="relative isolate inline-block shrink-0"
      style={{ width: size, height: size, filter: `drop-shadow(0 0 ${size / 4}px ${body.color}55)` }}
    >
      {body.hasRings && <span className="thumb-ring thumb-ring-back" />}
      <span className={real ? 'thumb-sphere thumb-spin' : 'thumb-sphere'} style={sphere} />
      <span className="thumb-sphere thumb-shade" />
      {body.hasRings && <span className="thumb-ring thumb-ring-front" />}
    </span>
  );
}