import * as THREE from 'three';
import type { SettingsValues } from '@/state/settingsStore';

export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function pixelRatioFor(quality: SettingsValues['quality']): number {
  const dpr = window.devicePixelRatio || 1;
  switch (quality) {
    case 'low': return 1;
    case 'medium': return Math.min(dpr, 1.5);
    case 'high': return Math.min(dpr, 2);
    default: return Math.min(dpr, window.innerWidth < 768 ? 1.5 : 2);
  }
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  quality: SettingsValues['quality'],
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality !== 'low',
    alpha: false,
    powerPreference: quality === 'low' ? 'low-power' : 'high-performance',
  });
  renderer.setPixelRatio(pixelRatioFor(quality));
  return renderer;
}

type Disposable = { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const o = obj as unknown as Disposable;
    o.geometry?.dispose();
    if (Array.isArray(o.material)) o.material.forEach(disposeMaterial);
    else if (o.material) disposeMaterial(o.material);
  });
}