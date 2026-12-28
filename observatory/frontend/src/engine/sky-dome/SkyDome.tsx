import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { readRgbVar } from '@/design-system/tokens/colors';
import { shouldReduceMotion } from '@/design-system/tokens/motion';
import {
  DEG, RAD, clamp, equatorialToHorizontal, horizontalToVector, julianDate, lstDeg, norm360,
  precessEquatorial,
} from '@/engine/core/astroMath';
import { bodyEquatorial, moonIllumination, type BodyId } from '@/engine/core/ephemeris';
import { ciToRgb, loadSkyData, slugify, type SkyData } from '@/engine/core/skyData';
import { createRenderer, disposeObject, webglAvailable } from '@/engine/core/three';
import { STAR_FRAG, STAR_VERT } from '@/engine/sky-dome/starShader';
import { useSettingsStore } from '@/state/settingsStore';
import { cn } from '@/utils/cn';

export type DomeKind = 'sun' | 'moon' | 'planet' | 'star' | 'deep_sky';
export interface DomeMarker { slug: string; name: string; ra: number; dec: number }
export interface DomeSelection { slug: string; name: string; kind: DomeKind; altDeg: number; azDeg: number }
export interface SkyDomeProps {
  lat: number;
  lon: number;
  time: Date;
  deepSky: DomeMarker[];
  showLines: boolean;
  showLabels: boolean;
  onSelect: (selection: DomeSelection | null) => void;
  className?: string;
}

const R_STAR = 100;
const R_BODY = 90;
const LABEL_CLASS =
  'pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[11px] text-ink/85 [text-shadow:0_0_4px_#000]';

type Group = 'body' | 'star' | 'dso' | 'dir' | 'const';
interface Item {
  slug: string;
  name: string;
  kind: DomeKind | null;
  group: Group;
  color: number;
  dir: THREE.Vector3;
  eq: THREE.Vector3 | null;
  sprite: THREE.Sprite | null;
  el: HTMLSpanElement;
  alt: number;
  az: number;
  sx: number;
  sy: number;
  on: boolean;
  shown: boolean;
}

const BODY_DEFS: { id: BodyId; name: string; kind: DomeKind; color: number; scale: number }[] = [
  { id: 'sun', name: 'Sun', kind: 'sun', color: 0xffd27a, scale: 16 },
  { id: 'moon', name: 'Moon', kind: 'moon', color: 0xffffff, scale: 3.4 },
  { id: 'mercury', name: 'Mercury', kind: 'planet', color: 0xd7d0c4, scale: 2.0 },
  { id: 'venus', name: 'Venus', kind: 'planet', color: 0xfff2cf, scale: 4.2 },
  { id: 'mars', name: 'Mars', kind: 'planet', color: 0xff8a5c, scale: 2.6 },
  { id: 'jupiter', name: 'Jupiter', kind: 'planet', color: 0xffe2b8, scale: 3.6 },
  { id: 'saturn', name: 'Saturn', kind: 'planet', color: 0xf1dfa6, scale: 2.8 },
  { id: 'uranus', name: 'Uranus', kind: 'planet', color: 0xaeeeee, scale: 1.9 },
  { id: 'neptune', name: 'Neptune', kind: 'planet', color: 0x7ea4ff, scale: 1.8 },
];

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(64, 64, 52, 0, Math.PI * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawMoon(canvas: HTMLCanvasElement, k: number, waxing: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const s = canvas.width;
  const r = s * 0.42;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.fillStyle = 'rgba(70,76,92,0.85)'; // the dark side, faintly lit by Earthshine
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  if (!waxing) ctx.scale(-1, 1);
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  ctx.ellipse(0, 0, Math.max(0.01, r * Math.abs(1 - 2 * k)), r, 0, Math.PI / 2, -Math.PI / 2, k < 0.5);
  ctx.closePath();
  const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#f4f1e8');
  grad.addColorStop(1, '#cfcabb');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

export function SkyDome(props: SkyDomeProps) {
  const quality = useSettingsStore((s) => s.quality);
  const motion = useSettingsStore((s) => s.motion);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'nogl'>('loading');

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!host || !canvas || !labels) return undefined;
    if (!webglAvailable()) {
      setStatus('nogl');
      return undefined;
    }
    setStatus('loading');

    const reduce = shouldReduceMotion(motion);
    let disposed = false;
    let raf = 0;
    let dirty = true;

    const renderer = createRenderer(canvas, quality);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
    const eqGroup = new THREE.Group();
    eqGroup.matrixAutoUpdate = false;
    scene.add(eqGroup);

    const glowTex = makeGlowTexture();
    const ringTex = makeRingTexture();
    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = 128;
    moonCanvas.height = 128;
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.colorSpace = THREE.SRGBColorSpace;

    // ground: hides everything below the horizon
    const ground = new THREE.Mesh(
      new THREE.SphereGeometry(98, 48, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x04060c, side: THREE.BackSide }),
    );
    ground.renderOrder = -1;
    scene.add(ground);

    const horizonPts: number[] = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      horizonPts.push(97 * Math.sin(a), 0.05, -97 * Math.cos(a));
    }
    const horizonGeo = new THREE.BufferGeometry();
    horizonGeo.setAttribute('position', new THREE.Float32BufferAttribute(horizonPts, 3));
    const horizonMat = new THREE.LineBasicMaterial({ color: 0x7c9cff, transparent: true, opacity: 0.45 });
    scene.add(new THREE.Line(horizonGeo, horizonMat));

    const selRing = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: ringTex, color: 0xffffff, transparent: true, depthWrite: false }),
    );
    selRing.scale.setScalar(4.5);
    selRing.visible = false;
    scene.add(selRing);

    // ---------- items (anything that can carry a label or be selected) ----------
    const bodies: Item[] = [];
    const starItems: Item[] = [];
    const dsos: Item[] = [];
    const dirs: Item[] = [];
    const consts: Item[] = [];
    const lists = [bodies, starItems, dsos, dirs, consts];
    let selected: Item | null = null;

    const makeLabel = (text: string): HTMLSpanElement => {
      const el = document.createElement('span');
      el.textContent = text;
      el.className = LABEL_CLASS;
      el.style.display = 'none';
      labels.appendChild(el);
      return el;
    };
    const makeItem = (
      group: Group, slug: string, name: string, kind: DomeKind | null, color: number,
      eq: THREE.Vector3 | null, sprite: THREE.Sprite | null,
    ): Item => ({
      group, slug, name, kind, color, eq, sprite, el: makeLabel(name),
      dir: new THREE.Vector3(0, 1, 0), alt: 0, az: 0, sx: 0, sy: 0, on: false, shown: false,
    });

    for (const def of BODY_DEFS) {
      const isMoon = def.id === 'moon';
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: isMoon ? moonTex : glowTex,
          color: def.color,
          transparent: true,
          depthWrite: false,
          blending: isMoon ? THREE.NormalBlending : THREE.AdditiveBlending,
        }),
      );
      sprite.scale.setScalar(def.scale);
      scene.add(sprite);
      bodies.push(makeItem('body', def.id, def.name, def.kind, def.color, null, sprite));
    }
    ([['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const).forEach(([name, az]) => {
      const item = makeItem('dir', name.toLowerCase(), name, null, 0xffffff, null, null);
      const v = horizontalToVector(0, az, 1);
      item.dir.set(v[0], v[1], v[2]);
      dirs.push(item);
    });

    const yearsNow = (): number =>
      (julianDate(propsRef.current.time.getTime()) - 2451545) / 365.25;
    const eqVector = (ra: number, dec: number): THREE.Vector3 => {
      const p = precessEquatorial(ra, dec, yearsNow());
      const r = p.ra * DEG;
      const d = p.dec * DEG;
      return new THREE.Vector3(Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d));
    };

    // ---------- stars + constellation lines (after the data loads) ----------
    const starUniforms = { uScale: { value: 1 }, uOpacity: { value: 1 }, uNight: { value: 0 } };
    let starMaterial: THREE.ShaderMaterial | null = null;
    let lineMaterial: THREE.LineBasicMaterial | null = null;
    let lineObject: THREE.LineSegments | null = null;

    const build = (data: SkyData): void => {
      const limit =
        quality === 'low' ? 800 : quality === 'medium' ? 1800
          : quality === 'auto' && window.innerWidth < 768 ? 1400 : Number.MAX_SAFE_INTEGER;
      const stars = [...data.stars].sort((a, b) => a.mag - b.mag).slice(0, limit);
      const n = stars.length;
      const pos = new Float32Array(n * 3);
      const size = new Float32Array(n);
      const col = new Float32Array(n * 3);
      const bright = new Float32Array(n);
      stars.forEach((s, i) => {
        const v = eqVector(s.ra, s.dec);
        pos.set([v.x * R_STAR, v.y * R_STAR, v.z * R_STAR], i * 3);
        size[i] = 1.2 + 6.0 * 10 ** (-0.16 * (s.mag + 1.5));
        const [r, g, b] = ciToRgb(s.ci);
        col.set([r, g, b], i * 3);
        bright[i] = clamp(1.0 - (s.mag - 1) * 0.12, 0.35, 1);
        if (s.name && s.mag <= 2.3) {
          const item = makeItem('star', slugify(s.name), s.name, 'star', 0xffffff, v, null);
          starItems.push(item);
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
      geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
      starMaterial = new THREE.ShaderMaterial({
        uniforms: starUniforms,
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, starMaterial);
      points.frustumCulled = false;
      eqGroup.add(points);

      const segs: number[] = [];
      for (const c of data.constellations) {
        const sum = new THREE.Vector3();
        let count = 0;
        for (const [a, b] of c.lines) {
          const sa = data.byHip.get(a);
          const sb = data.byHip.get(b);
          if (!sa || !sb) continue;
          const va = eqVector(sa.ra, sa.dec);
          const vb = eqVector(sb.ra, sb.dec);
          segs.push(
            va.x * R_STAR, va.y * R_STAR, va.z * R_STAR,
            vb.x * R_STAR, vb.y * R_STAR, vb.z * R_STAR,
          );
          sum.add(va).add(vb);
          count += 2;
        }
        if (count > 0) {
          consts.push(makeItem('const', c.id, c.name, null, 0xffffff, sum.normalize(), null));
        }
      }
      if (segs.length > 0) {
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
        lineMaterial = new THREE.LineBasicMaterial({ color: 0x7c9cff, transparent: true, opacity: 0.35, depthWrite: false });
        lineObject = new THREE.LineSegments(lg, lineMaterial);
        lineObject.frustumCulled = false;
        eqGroup.add(lineObject);
      }
    };

    const rebuildDso = (markers: DomeMarker[]): void => {
      if (selected && dsos.includes(selected)) selected = null;
      for (const item of dsos) {
        if (item.sprite) {
          scene.remove(item.sprite);
          item.sprite.material.dispose();
        }
        item.el.remove();
      }
      dsos.length = 0;
      for (const m of markers.slice(0, 60)) {
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: ringTex, color: 0x7c9cff, transparent: true, depthWrite: false }),
        );
        sprite.scale.setScalar(2.4);
        scene.add(sprite);
        dsos.push(makeItem('dso', m.slug, m.name, 'deep_sky', 0x7c9cff, eqVector(m.ra, m.dec), sprite));
      }
    };

    // ---------- camera / view ----------
    const view = { yaw: propsRef.current.lat >= 0 ? 180 : 0, pitch: 38, fov: 70 };
    const forward = new THREE.Vector3();
    const applyCamera = (): void => {
      const v = horizontalToVector(view.pitch, view.yaw, 1);
      camera.lookAt(v[0], v[1], v[2]);
      forward.set(v[0], v[1], v[2]);
      if (camera.fov !== view.fov) {
        camera.fov = view.fov;
        camera.updateProjectionMatrix();
      }
    };

    // ---------- sky update (time / place / theme changed) ----------
    let moonK = -1;
    let moonWaxing = true;
    const lineColor = new THREE.Color();
    const clear = new THREE.Color(0x050814);

    const updateSky = (theme: string): void => {
      const p = propsRef.current;
      const ms = p.time.getTime();
      const lst = lstDeg(julianDate(ms), p.lon);
      const night = theme === 'night';
      const toScene = (ra: number, dec: number): THREE.Vector3 => {
        const h = equatorialToHorizontal(ra, dec, lst, p.lat);
        const v = horizontalToVector(h.alt, h.az, 1);
        return new THREE.Vector3(v[0], v[1], v[2]);
      };
      eqGroup.matrix.makeBasis(toScene(0, 0), toScene(90, 0), toScene(0, 90));
      eqGroup.matrixWorldNeedsUpdate = true;

      let sunAlt = -30;
      for (const item of bodies) {
        const id = item.slug as BodyId;
        const eq = bodyEquatorial(id, ms);
        const h = equatorialToHorizontal(eq.ra, eq.dec, lst, p.lat);
        let alt = h.alt;
        if (id === 'moon') alt -= Math.asin(Math.min(1, 1 / eq.dist)) * RAD * Math.cos(alt * DEG);
        if (id === 'sun') sunAlt = alt;
        const v = horizontalToVector(alt, h.az, 1);
        item.dir.set(v[0], v[1], v[2]);
        item.alt = alt;
        item.az = h.az;
        item.sprite?.position.copy(item.dir).multiplyScalar(R_BODY);
        if (id === 'moon') {
          const il = moonIllumination(ms);
          if (Math.abs(il.fraction - moonK) > 0.004 || il.waxing !== moonWaxing) {
            moonK = il.fraction;
            moonWaxing = il.waxing;
            drawMoon(moonCanvas, il.fraction, il.waxing);
            moonTex.needsUpdate = true;
          }
        }
      }
      for (const group of [starItems, dsos, consts]) {
        for (const item of group) {
          if (!item.eq) continue;
          item.dir.copy(item.eq).applyMatrix4(eqGroup.matrix).normalize();
          item.alt = Math.asin(clamp(item.dir.y, -1, 1)) * RAD;
          item.az = norm360(Math.atan2(item.dir.x, -item.dir.z) * RAD);
          item.sprite?.position.copy(item.dir).multiplyScalar(R_BODY);
        }
      }

      // sky color, star visibility
      const t = clamp((sunAlt + 18) / 18, 0, 1);
      if (night) clear.setRGB(0.22 * t, 0, 0);
      else if (sunAlt > 0) {
        const k = clamp(sunAlt / 20, 0, 1);
        clear.setRGB(0.106 + 0.12 * k, 0.165 + 0.21 * k, 0.36 + 0.27 * k);
      } else clear.setRGB(0.02 + 0.086 * t, 0.031 + 0.134 * t, 0.078 + 0.282 * t);
      renderer.setClearColor(clear);
      starUniforms.uOpacity.value = clamp((-4 - sunAlt) / 8, 0, 1);
      starUniforms.uNight.value = night ? 1 : 0;

      const [ar, ag, ab] = readRgbVar('--c-accent');
      lineColor.setRGB(ar / 255, ag / 255, ab / 255);
      lineMaterial?.color.copy(lineColor);
      if (lineMaterial) lineMaterial.opacity = 0.35 * starUniforms.uOpacity.value;
      horizontalMaterialTint(night);
      ground.material.color.setHex(night ? 0x050000 : 0x04060c);
      for (const list of lists) {
        for (const item of list) {
          if (item.sprite && item !== selRing as unknown) {
            item.sprite.material.color.setHex(night ? 0xff5a48 : item.color);
          }
        }
      }
      selRing.material.color.setHex(night ? 0xff5a48 : 0xffffff);
      dirty = true;
    };
    const horizontalMaterialTint = (night: boolean): void => {
      horizonMat.color.setHex(night ? 0xb02a20 : 0x7c9cff);
    };

    // ---------- projection + labels ----------
    const proj = new THREE.Vector3();
    const project = (): void => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      const { showLabels, showLines } = propsRef.current;
      for (const list of lists) {
        for (const item of list) {
          proj.copy(item.dir).multiplyScalar(R_BODY);
          const front = item.dir.dot(forward) > 0.05;
          proj.project(camera);
          item.sx = (proj.x * 0.5 + 0.5) * w;
          item.sy = (-proj.y * 0.5 + 0.5) * h;
          item.on = front && item.alt > -1 && item.sx > -20 && item.sx < w + 20 && item.sy > -20 && item.sy < h + 20;
          const wanted =
            item.group === 'body' || item.group === 'dir' ||
            (item.group === 'const' ? showLines && showLabels : showLabels);
          const show = item.on && wanted;
          if (show) item.el.style.transform = `translate(${(item.sx + 8).toFixed(1)}px, ${(item.sy + 6).toFixed(1)}px)`;
          if (show !== item.shown) {
            item.shown = show;
            item.el.style.display = show ? '' : 'none';
          }
        }
      }
      if (selected) {
        selRing.visible = true;
        selRing.position.copy(selected.dir).multiplyScalar(R_BODY);
      } else selRing.visible = false;
    };

    // ---------- interaction ----------
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let moved = 0;
    let vx = 0;
    let vy = 0;
    const handlePick = (clientX: number, clientY: number): void => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      let best: Item | null = null;
      let bestD = 38 * 38;
      for (const list of lists) {
        for (const item of list) {
          if (!item.kind || !item.on) continue;
          const d = (item.sx - x) ** 2 + (item.sy - y) ** 2;
          if (d < bestD) {
            bestD = d;
            best = item;
          }
        }
      }
      selected = best;
      dirty = true;
      propsRef.current.onSelect(
        best && best.kind
          ? { slug: best.slug, name: best.name, kind: best.kind, altDeg: best.alt, azDeg: best.az }
          : null,
      );
    };
    const onDown = (e: PointerEvent): void => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vx = 0;
      vy = 0;
      if (pointers.size === 1) moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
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
        const k = view.fov / Math.max(1, canvas.clientHeight);
        view.yaw = norm360(view.yaw - dx * k);
        view.pitch = clamp(view.pitch + dy * k, -5, 89);
        vx = -dx * k;
        vy = dy * k;
        moved += Math.abs(dx) + Math.abs(dy);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0 && dist > 0) view.fov = clamp((view.fov * pinchDist) / dist, 25, 100);
          pinchDist = dist;
          moved += 10;
        }
      }
      dirty = true;
    };
    const onUp = (e: PointerEvent): void => {
      const had = pointers.delete(e.pointerId);
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (had && pointers.size === 0) {
        pinchDist = 0;
        if (moved < 6) handlePick(e.clientX, e.clientY);
      }
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      view.fov = clamp(view.fov * Math.exp(e.deltaY * 0.0012), 25, 100);
      dirty = true;
    };
    const onKey = (e: KeyboardEvent): void => {
      const step = view.fov / 14;
      if (e.key === 'ArrowLeft') view.yaw = norm360(view.yaw - step);
      else if (e.key === 'ArrowRight') view.yaw = norm360(view.yaw + step);
      else if (e.key === 'ArrowUp') view.pitch = clamp(view.pitch + step, -5, 89);
      else if (e.key === 'ArrowDown') view.pitch = clamp(view.pitch - step, -5, 89);
      else if (e.key === '+' || e.key === '=') view.fov = clamp(view.fov * 0.9, 25, 100);
      else if (e.key === '-') view.fov = clamp(view.fov * 1.1, 25, 100);
      else return;
      e.preventDefault();
      dirty = true;
    };
    const onLost = (e: Event): void => {
      e.preventDefault();
      if (!disposed) setStatus('nogl');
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
      starUniforms.uScale.value = renderer.getPixelRatio() * clamp(h / 900, 0.75, 1.4);
      dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    // ---------- main loop ----------
    let lastKey = '';
    let lastDeep: DomeMarker[] | null = null;
    let lastLines: boolean | null = null;
    let lastLabels: boolean | null = null;
    let last = performance.now();
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const theme = useSettingsStore.getState().theme;
      if (p.deepSky !== lastDeep) {
        lastDeep = p.deepSky;
        rebuildDso(p.deepSky);
        lastKey = '';
      }
      const key = `${p.lat}|${p.lon}|${Math.floor(p.time.getTime() / 1000)}|${theme}`;
      if (key !== lastKey) {
        lastKey = key;
        updateSky(theme);
      }
      if (p.showLines !== lastLines || p.showLabels !== lastLabels) {
        lastLines = p.showLines;
        lastLabels = p.showLabels;
        if (lineObject) lineObject.visible = p.showLines;
        dirty = true;
      }
      if (pointers.size === 0 && !reduce && (Math.abs(vx) > 0.002 || Math.abs(vy) > 0.002)) {
        view.yaw = norm360(view.yaw + vx);
        view.pitch = clamp(view.pitch + vy, -5, 89);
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

    loadSkyData()
      .then((data) => {
        if (disposed) return;
        build(data);
        lastKey = '';
        setStatus('ready');
      })
      .catch(() => {
        if (!disposed) setStatus('error');
      });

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
      ringTex.dispose();
      moonTex.dispose();
      renderer.dispose();
    };
  }, [quality, motion]);

  return (
    <div ref={hostRef} className={cn('relative h-full w-full overflow-hidden bg-bg', props.className)}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="Interactive map of the sky. Drag to look around, scroll to zoom, arrow keys to move."
        className="absolute inset-0 h-full w-full cursor-grab touch-none outline-none active:cursor-grabbing"
      />
      <div ref={labelsRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {status === 'loading' && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 text-center text-sm text-muted">
          Loading stars…
        </p>
      )}
      {status === 'error' && (
        <p className="pointer-events-none absolute inset-x-3 bottom-20 rounded-lg bg-surface/80 px-3 py-2 text-xs text-warning">
          Star data is missing (public/data/bright_stars.json). Planets and the Moon are still shown.
        </p>
      )}
      {status === 'nogl' && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
          The 3D sky needs WebGL, which is unavailable or was interrupted. Use the Timeline view,
          or reload the page.
        </p>
      )}
    </div>
  );
}