import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HERO_IMAGE } from '@/data/assetManifest';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { clamp } from '@/engine/core/astroMath';
import { DeepSpaceHero } from '@/engine/particles/DeepSpaceHero';
import { useImageInfo, type ImageInfo } from '@/hooks/useImageInfo';
import { useSettingsStore } from '@/state/settingsStore';

/** Real deep-sky photo with cursor parallax and clickable object markers. Falls back to the simulated galaxy. */
export function RealSkyHero() {
  const info = useImageInfo(HERO_IMAGE.file);
  if (info.status === 'error') return <DeepSpaceHero />;
  return <HeroImage info={info} />;
}

function HeroImage({ info }: { info: ImageInfo }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const motion = useSettingsStore((s) => s.motion);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const measure = (): void => setSize({ w: host.clientWidth, h: host.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    measure();
    return () => observer.disconnect();
  }, []);

  // Cover the box (with 10% spare for parallax) and keep the galaxy right of the headline.
  let box: { w: number; h: number; left: number; top: number } | null = null;
  if (info.status === 'ok' && size.w > 1 && size.h > 1) {
    const s = Math.max(size.w / info.width, size.h / info.height) * 1.1;
    const w = info.width * s;
    const h = info.height * s;
    box = { w, h, left: clamp(0.64 * size.w - w / 2, size.w - w, 0), top: (size.h - h) / 2 };
  }
  const hasBox = box !== null;
  const aspectOk =
    info.status === 'ok' &&
    Math.abs(info.width / info.height - HERO_IMAGE.width / HERO_IMAGE.height) < 0.04;

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !hasBox) return undefined;
    if (shouldReduceMotion(motion)) {
      layer.style.transform = 'none';
      return undefined;
    }
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    let last = performance.now();
    const onMove = (e: PointerEvent): void => {
      tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
    };
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = 1 - 0.002 ** dt; // damping
      cx += (tx - cx) * k;
      cy += (ty - cy) * k;
      const drift = Math.sin(now / 9000) * 0.25; // very slow idle rotation
      layer.style.transform = `translate3d(${(-cx * 22).toFixed(2)}px, ${(-cy * 14).toFixed(2)}px, 0) rotate(${(cx * 0.6 + drift).toFixed(3)}deg)`;
    };
    raf = requestAnimationFrame(frame);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [motion, hasBox]);

  return (
    <div ref={hostRef} className="absolute inset-0 overflow-hidden">
      {box && (
        <div
          ref={layerRef}
          className="absolute will-change-transform"
          style={{ left: box.left, top: box.top, width: box.w, height: box.h }}
        >
          <img
            src={HERO_IMAGE.file}
            alt=""
            aria-hidden
            decoding="async"
            draggable={false}
            className="hero-fade h-full w-full select-none object-cover"
          />
          {aspectOk &&
            HERO_IMAGE.markers.map((m) => (
              <Link
                key={m.slug}
                to={`/objects/${m.slug}`}
                aria-label={`Open ${m.name}`}
                className="group absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/50 transition-transform duration-200 hover:scale-110 hover:border-accent focus-visible:scale-110"
                style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.r * 200}%`, minWidth: 28, aspectRatio: '1' }}
              >
                <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line/60 bg-surface/85 px-2.5 py-1 text-xs opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {m.name}
                </span>
              </Link>
            ))}
        </div>
      )}
      <div aria-hidden className="nebula nebula-a opacity-60 mix-blend-screen" />
      <div aria-hidden className="nebula nebula-b opacity-60 mix-blend-screen" />
      {/* readability: dark behind the headline, clear over the galaxy */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/90 via-bg/40 to-transparent md:bg-gradient-to-r md:from-bg/90 md:via-bg/45 md:to-transparent"
      />
      {HERO_IMAGE.credit && info.status === 'ok' && (
        <p className="pointer-events-none absolute bottom-2 right-3 z-10 text-[10px] text-muted/80">
          Image: {HERO_IMAGE.credit}
        </p>
      )}
    </div>
  );
}