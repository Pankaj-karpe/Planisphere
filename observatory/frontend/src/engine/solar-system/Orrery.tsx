import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SATURN_RING, TEXTURE_ASSETS } from '@/data/assetManifest';
import { SOLAR_BODIES, type SolarBodyId } from '@/data/solarSystem';
import { readRgbVar } from '@/design-system/tokens/colors';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import { DEG, clamp, norm360 } from '@/engine/core/astroMath';
import {
  ORRERY_IDS, heliocentric, orbitPath, type Heliocentric, type OrreryId,
} from '@/engine/core/ephemeris';
import { createRenderer, disposeObject, webglAvailable } from '@/engine/core/three';
import { makeProceduralRingTexture, makeProceduralTexture } from '@/engine/solar-system/proceduralTextures';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';

export interface OrreryProps {
  timeMs: number;
  onPick: (id: OrreryId) => void;
  className?: string;
}

// Body sizes are exaggerated and distances use a square-root scale, otherwise nothing is visible.
const SIZE: Record<OrreryId, number> = {
  mercury: 0.35, venus: 0.6, earth: 0.65, mars: 0.45, jupiter: 1.7, saturn: 1.4, uranus: 1.0, neptune: 0.95,
};
const SPIN: Record<OrreryId, number> = { // radians per second, cosmetic only
  mercury: 0.15, venus: -0.06, earth: 0.8, mars: 0.75, jupiter: 1.8, saturn: 1.6, uranus: -1.0, neptune: 1.1,
};
const SUN_R = 2.2;
const LABEL_CLASS =
  'pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[11px] text-ink/90 [text-shadow:0_0_4px_#000]';

const compress = (au: number): number => 6 * Math.sqrt(au);

function toScene(p: Heliocentric, out: THREE.Vector3): THREE.Vector3 {
  const f = p.r > 0 ? compress(p.r) / p.r : 0;
  return out.set(p.x * f, p.z * f, -p.y * f); // the ecliptic plane becomes the scene's floor
}

const isOrreryId = (value: unknown): value is OrreryId =>
  typeof value === 'string' && (ORRERY_IDS as readonly string[]).includes(value);

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Body {
  id: OrreryId;
  tilt: THREE.Group;
  mesh: THREE.Mesh;
  label: HTMLSpanElement;
  radius: number;
}

export function Orrery({ timeMs, onPick, className }: OrreryProps) {
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ timeMs, onPick });
  propsRef.current = { timeMs, onPick };
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!host || !canvas || !labels) return undefined;
    if (!webglAvailable()) {
      setNoGl(true);
      return undefined;
    }
    const reduce = shouldReduceMotion(motion);
    let disposed = false;
    let raf = 0;
    let dirty = true;

    const renderer = createRenderer(canvas, quality);
    renderer.setClearColor(0x02030a);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 700);
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // backdrop stars
    const pts: number[] = [];
    for (let i = 0; i < 900; i += 1) {
      const z = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      pts.push(320 * r * Math.cos(a), 320 * z, 320 * r * Math.sin(a));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.75 }),
      ),
    );

    scene.add(new THREE.AmbientLight(0xffffff, 0.3));
    scene.add(new THREE.PointLight(0xffffff, 3, 0, 0)); // at the Sun, no fall-off

    const loadMap = (mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial, id: SolarBodyId): void => {
      const apply = (tex: THREE.Texture): void => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        mat.map = tex;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        dirty = true;
      };
      loader.load(TEXTURE_ASSETS[id].file, apply, undefined, () => apply(makeProceduralTexture(id)));
    };

    // Sun
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 48, 32), sunMat));
    loadMap(sunMat, 'sun');
    const glowTex = makeGlowTexture();
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    glow.scale.setScalar(12);
    scene.add(glow);

    // Planets
    const bodies: Body[] = [];
    const pickMeshes: THREE.Mesh[] = [];
    const makeLabel = (text: string): HTMLSpanElement => {
      const el = document.createElement('span');
      el.textContent = text;
      el.className = LABEL_CLASS;
      el.style.display = 'none';
      labels.appendChild(el);
      return el;
    };
    for (const id of ORRERY_IDS) {
      const radius = SIZE[id];
      const tilt = new THREE.Group();
      tilt.rotation.z = SOLAR_BODIES[id].tiltDeg * DEG;
      const mat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1, metalness: 0 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), mat);
      tilt.add(mesh);
      loadMap(mat, id);

      // an invisible, bigger sphere so tiny planets are easy to click
      const pick = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(radius * 1.8, 0.9), 12, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      );
      pick.userData.id = id;
      tilt.add(pick);
      pickMeshes.push(pick);

      if (SOLAR_BODIES[id].hasRings) {
        const inner = radius * 1.25;
        const outer = radius * 2.3;
        const geo = new THREE.RingGeometry(inner, outer, 128, 1);
        const posAttr = geo.getAttribute('position');
        const uvAttr = geo.getAttribute('uv');
        for (let i = 0; i < posAttr.count; i += 1) {
          const r = Math.hypot(posAttr.getX(i), posAttr.getY(i));
          uvAttr.setXY(i, (r - inner) / (outer - inner), 0.5);
        }
        const ringMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, color: 0xe8e0d0 });
        const ring = new THREE.Mesh(geo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        tilt.add(ring);
        const applyRing = (t: THREE.Texture): void => {
          if (disposed) {
            t.dispose();
            return;
          }
          t.colorSpace = THREE.SRGBColorSpace;
          ringMat.map = t;
          ringMat.needsUpdate = true;
          dirty = true;
        };
        loader.load(SATURN_RING.file, applyRing, undefined, () => applyRing(makeProceduralRingTexture()));
      }
      scene.add(tilt);
      bodies.push({ id, tilt, mesh, label: makeLabel(SOLAR_BODIES[id].name), radius });
    }

    // Orbit lines (computed once, from the starting date)
    const orbitMat = new THREE.LineBasicMaterial({ color: 0x7c9cff, transparent: true, opacity: 0.35 });
    const tmp = new THREE.Vector3();
    for (const id of ORRERY_IDS) {
      const points = orbitPath(id, propsRef.current.timeMs, 240).map((p) => toScene(p, new THREE.Vector3()));
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), orbitMat));
    }

    const updatePositions = (ms: number): void => {
      for (const b of bodies) b.tilt.position.copy(toScene(heliocentric(b.id, ms), tmp));
      dirty = true;
    };
    let lastTime = propsRef.current.timeMs;
    updatePositions(lastTime);

    let lastTheme = '';
    const applyTheme = (theme: string): void => {
      lastTheme = theme;
      const [r, g, b] = readRgbVar('--c-accent');
      orbitMat.color.setRGB(r / 255, g / 255, b / 255);
      dirty = true;
    };

    // ---------- camera ----------
    const view = { yaw: 25, pitch: 48, dist: 80 };
    const applyCamera = (): void => {
      const p = view.pitch * DEG;
      const y = view.yaw * DEG;
      camera.position.set(
        view.dist * Math.cos(p) * Math.sin(y),
        view.dist * Math.sin(p),
        view.dist * Math.cos(p) * Math.cos(y),
      );
      camera.lookAt(0, 0, 0);
    };

    const proj = new THREE.Vector3();
    const project = (): void => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      for (const b of bodies) {
        proj.copy(b.tilt.position);
        proj.y += b.radius * 1.5;
        proj.project(camera);
        const visible = proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1;
        if (visible) {
          b.label.style.transform = `translate(${((proj.x * 0.5 + 0.5) * w + 6).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * h - 8).toFixed(1)}px)`;
        }
        b.label.style.display = visible ? '' : 'none';
      }
    };

    // ---------- interaction ----------
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickAt = (cx: number, cy: number): OrreryId | null => {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const id: unknown = raycaster.intersectObjects(pickMeshes, false)[0]?.object.userData.id;
      return isOrreryId(id) ? id : null;
    };
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    let moved = 0;
    let vx = 0;
    let vy = 0;
    const onDown = (e: PointerEvent): void => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vx = 0;
      vy = 0;
      if (pointers.size === 1) moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
      }
    };
    const onMove = (e: PointerEvent): void => {
      const p = pointers.get(e.pointerId);
      if (!p) {
        if (pointers.size === 0) canvas.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1) {
        view.yaw = norm360(view.yaw - dx * 0.35);
        view.pitch = clamp(view.pitch + dy * 0.3, 5, 89);
        vx = -dx * 0.35;
        vy = dy * 0.3;
        moved += Math.abs(dx) + Math.abs(dy);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch > 0 && d > 0) view.dist = clamp((view.dist * pinch) / d, 14, 130);
          pinch = d;
          moved += 10;
        }
      }
      dirty = true;
    };
    const onUp = (e: PointerEvent): void => {
      const had = pointers.delete(e.pointerId);
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (had && pointers.size === 0) {
        pinch = 0;
        if (moved < 6) {
          const id = pickAt(e.clientX, e.clientY);
          if (id) propsRef.current.onPick(id);
        }
      }
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      view.dist = clamp(view.dist * Math.exp(e.deltaY * 0.0012), 14, 130);
      dirty = true;
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') view.yaw = norm360(view.yaw - 5);
      else if (e.key === 'ArrowRight') view.yaw = norm360(view.yaw + 5);
      else if (e.key === 'ArrowUp') view.pitch = clamp(view.pitch + 4, 5, 89);
      else if (e.key === 'ArrowDown') view.pitch = clamp(view.pitch - 4, 5, 89);
      else if (e.key === '+' || e.key === '=') view.dist = clamp(view.dist * 0.9, 14, 130);
      else if (e.key === '-') view.dist = clamp(view.dist * 1.1, 14, 130);
      else return;
      e.preventDefault();
      dirty = true;
    };
    const onLost = (e: Event): void => {
      e.preventDefault();
      if (!disposed) setNoGl(true);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('keydown', onKey);
    canvas.addEventListener('webglcontextlost', onLost);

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
      const t = propsRef.current.timeMs;
      if (t !== lastTime) {
        lastTime = t;
        updatePositions(t);
      }
      const theme = useSettingsStore.getState().theme;
      if (theme !== lastTheme) applyTheme(theme);
      if (!reduce) {
        for (const b of bodies) b.mesh.rotation.y += SPIN[b.id] * dt;
        dirty = true;
      }
      if (pointers.size === 0 && !reduce && (Math.abs(vx) > 0.01 || Math.abs(vy) > 0.01)) {
        view.yaw = norm360(view.yaw + vx);
        view.pitch = clamp(view.pitch + vy, 5, 89);
        const decay = 0.9 ** (dt * 60);
        vx *= decay;
        vy *= decay;
        dirty = true;
      }
      if (dirty) {
        dirty = false;
        applyCamera();
        project();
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
      canvas.removeEventListener('webglcontextlost', onLost);
      labels.replaceChildren();
      disposeObject(scene);
      glowTex.dispose();
      renderer.dispose();
    };
  }, [quality, motion]);

  return (
    <div ref={hostRef} className={cn('relative h-full w-full overflow-hidden bg-bg', className)}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="Interactive model of the solar system. Drag to rotate, scroll to zoom, arrow keys to move, click a planet to open it."
        className="absolute inset-0 h-full w-full cursor-grab touch-none outline-none"
      />
      <div ref={labelsRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {noGl && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
          The 3D model needs WebGL, which is unavailable or was interrupted. Reload the page.
        </p>
      )}
    </div>
  );
}