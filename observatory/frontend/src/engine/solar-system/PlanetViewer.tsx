import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EARTH_CLOUDS, SATURN_RING, TEXTURE_ASSETS } from '@/data/assetManifest';
import { SOLAR_BODIES, type SolarBodyId } from '@/data/solarSystem';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { DEG, clamp } from '@/engine/core/astroMath';
import { createRenderer, disposeObject, webglAvailable } from '@/engine/core/three';
import { makeProceduralRingTexture, makeProceduralTexture } from '@/engine/solar-system/proceduralTextures';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';

export interface PlanetViewerProps {
  bodyId: SolarBodyId;
  autoRotate: boolean;
  onTextureSource?: (source: 'file' | 'procedural') => void;
  className?: string;
}

const ATMOSPHERE: Partial<Record<SolarBodyId, { color: number; scale: number }>> = {
  earth: { color: 0x5aa0ff, scale: 1.12 },
  venus: { color: 0xffe0a0, scale: 1.1 },
  mars: { color: 0xff9a70, scale: 1.06 },
  sun: { color: 0xffaa44, scale: 1.25 },
};

export function PlanetViewer({ bodyId, autoRotate, onTextureSource, className }: PlanetViewerProps) {
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const autoRef = useRef(autoRotate);
  autoRef.current = autoRotate;
  const sourceCb = useRef(onTextureSource);
  sourceCb.current = onTextureSource;
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return undefined;
    if (!webglAvailable()) {
      setNoGl(true);
      return undefined;
    }
    const body = SOLAR_BODIES[bodyId];
    const reduce = shouldReduceMotion(motion);
    let disposed = false;
    let raf = 0;
    let dirty = true;

    const renderer = createRenderer(canvas, quality);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    const minDist = body.hasRings ? 3.6 : 2.2;
    let dist = body.hasRings ? 6.4 : 3.8;
    camera.position.set(0, 0, dist);

    const isSun = bodyId === 'sun';
    const light = new THREE.DirectionalLight(0xffffff, isSun ? 0 : 3.2);
    light.position.set(-4, 2.5, 4);
    scene.add(light, new THREE.AmbientLight(0xffffff, isSun ? 1 : 0.22));

    // backdrop stars
    const pts: number[] = [];
    for (let i = 0; i < 700; i += 1) {
      const z = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      pts.push(40 * r * Math.cos(a), 40 * z, 40 * r * Math.sin(a));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.7 })));

    const view = new THREE.Group();
    const tilt = new THREE.Group();
    tilt.rotation.z = body.tiltDeg * DEG;
    view.add(tilt);
    scene.add(view);

    const material = isSun
      ? new THREE.MeshBasicMaterial({ color: 0x333333 })
      : new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1, metalness: 0 });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
    tilt.add(planet);

    const atmo = ATMOSPHERE[bodyId];
    if (atmo) {
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(atmo.scale, 64, 48),
        new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(atmo.color) } },
          vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'varying vec3 vN; uniform vec3 uColor; void main(){ float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0,0.0,1.0))), 3.0); gl_FragColor = vec4(uColor, 1.0) * i; }',
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      tilt.add(glow);
    }

    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const setMap = (tex: THREE.Texture, source: 'file' | 'procedural'): void => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      const mat = material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      dirty = true;
      sourceCb.current?.(source);
    };
    loader.load(
      TEXTURE_ASSETS[bodyId].file,
      (tex) => setMap(tex, 'file'),
      undefined,
      () => setMap(makeProceduralTexture(bodyId), 'procedural'),
    );
    
        let clouds: THREE.Mesh | null = null;
    if (bodyId === 'earth') {
      loader.load(
        EARTH_CLOUDS.file,
        (cloudTex) => {
          if (disposed) {
            cloudTex.dispose();
            return;
          }
          cloudTex.colorSpace = THREE.SRGBColorSpace;
          const cloudMat = new THREE.MeshBasicMaterial({
            map: cloudTex, transparent: true, opacity: 0.55,
            blending: THREE.AdditiveBlending, depthWrite: false,
          });
          clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64), cloudMat);
          planet.add(clouds);
          dirty = true;
        },
        undefined,
        () => undefined,
      );
    }


    if (body.hasRings) {
      const geo = new THREE.RingGeometry(1.25, 2.3, 128, 1);
      const posAttr = geo.getAttribute('position');
      const uvAttr = geo.getAttribute('uv');
      for (let i = 0; i < posAttr.count; i += 1) {
        const r = Math.hypot(posAttr.getX(i), posAttr.getY(i));
        uvAttr.setXY(i, (r - 1.25) / (2.3 - 1.25), 0.5);
      }
      const ringMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, color: 0xe8e0d0 });
      const ring = new THREE.Mesh(geo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      tilt.add(ring);
      const applyRing = (tex: THREE.Texture): void => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        ringMat.map = tex;
        ringMat.needsUpdate = true;
        dirty = true;
      };
      loader.load(SATURN_RING.file, applyRing, undefined, () => applyRing(makeProceduralRingTexture()));
    }

    // ---------- interaction ----------
    let vy = 0;
    let lastT = 0;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const onDown = (e: PointerEvent): void => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vy = 0;
      lastT = e.timeStamp;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
      }
    };
    const onMove = (e: PointerEvent): void => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1) {
        planet.rotation.y += dx * 0.008;
        view.rotation.x = clamp(view.rotation.x + dy * 0.006, -1.1, 1.1);
        const dtMs = Math.max(8, e.timeStamp - lastT);
        vy = clamp((dx * 0.008) / (dtMs / 1000), -6, 6);
        lastT = e.timeStamp;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch > 0 && d > 0) dist = clamp((dist * pinch) / d, minDist, 9);
          pinch = d;
          camera.position.z = dist;
        }
      }
      dirty = true;
    };
    const onUp = (e: PointerEvent): void => {
      pointers.delete(e.pointerId);
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      pinch = 0;
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      dist = clamp(dist * Math.exp(e.deltaY * 0.001), minDist, 9);
      camera.position.z = dist;
      dirty = true;
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') planet.rotation.y -= 0.15;
      else if (e.key === 'ArrowRight') planet.rotation.y += 0.15;
      else if (e.key === 'ArrowUp') view.rotation.x = clamp(view.rotation.x - 0.1, -1.1, 1.1);
      else if (e.key === 'ArrowDown') view.rotation.x = clamp(view.rotation.x + 0.1, -1.1, 1.1);
      else if (e.key === '+' || e.key === '=') dist = clamp(dist * 0.9, minDist, 9);
      else if (e.key === '-') dist = clamp(dist * 1.1, minDist, 9);
      else return;
      camera.position.z = dist;
      e.preventDefault();
      dirty = true;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('keydown', onKey);

    const resize = (): void => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 2 || h < 2) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let last = performance.now();
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dragging = pointers.size > 0;
      if (!dragging) {
        const spin = (autoRef.current && !reduce ? 0.18 : 0) + (reduce ? 0 : vy);
        if (spin !== 0) {
          planet.rotation.y += spin * dt;
          dirty = true;
        }
        vy *= Math.exp(-dt * 2.2);
        if (Math.abs(vy) < 0.01) vy = 0;
      }
      if (dirty) {
        dirty = false;
        renderer.render(scene, camera);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKey);
      disposeObject(scene);
      renderer.dispose();
    };
  }, [bodyId, quality, motion]);

  return (
    <div ref={hostRef} className={cn('relative aspect-square w-full', className)}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={`Interactive 3D model of ${SOLAR_BODIES[bodyId].name}. Drag to spin, scroll to zoom, arrow keys to rotate.`}
        className="absolute inset-0 h-full w-full cursor-grab touch-none outline-none active:cursor-grabbing"
      />
      {noGl && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
          3D view needs WebGL, which is unavailable in this browser.
        </p>
      )}
    </div>
  );
}