import { describe, expect, it } from 'vitest';
import { LayoutController, LayoutEngine, runToSettled } from '@/workers/graphLayoutCore';
import {
  isLayoutRequest, isLayoutResponse, type LayoutEdge, type LayoutNode, type LayoutResponse,
} from '@/workers/graphLayout.types';

const nodes: LayoutNode[] = [
  { id: 'a', level: 1, arcOrder: 1 },
  { id: 'b', level: 1, arcOrder: 2 },
  { id: 'c', level: 2, arcOrder: 3 },
  { id: 'd', level: 3, arcOrder: 4 },
];
const edges: LayoutEdge[] = [
  { from: 'b', to: 'a', type: 'requires' },
  { from: 'c', to: 'b', type: 'requires' },
  { from: 'd', to: 'c', type: 'requires' },
  { from: 'd', to: 'a', type: 'produces' },
];
const bounds = { width: 1000, height: 700 };
const at = (xy: Float32Array, i: number) => ({ x: xy[2 * i] ?? NaN, y: xy[2 * i + 1] ?? NaN });

describe('message types', () => {
  it('accepts a valid init and rejects bad ones', () => {
    const ok = { type: 'init', version: 1, mode: 'force', nodes, edges, bounds, pinned: {} };
    expect(isLayoutRequest(ok)).toBe(true);
    expect(isLayoutRequest({ ...ok, bounds: { width: Number.NaN, height: 500 } })).toBe(false);
    expect(isLayoutRequest({ ...ok, mode: 'spiral' })).toBe(false);
    expect(isLayoutRequest({ ...ok, nodes: [{ id: '', level: 1, arcOrder: null }] })).toBe(false);
    expect(isLayoutRequest({ type: 'pin', version: 2, id: 'a', x: 1, y: Infinity })).toBe(false);
    expect(isLayoutRequest('nope')).toBe(false);
  });
  it('validates responses', () => {
    expect(isLayoutResponse({ type: 'positions', version: 1, positions: new Float32Array(2), settled: true, iteration: 3 })).toBe(true);
    expect(isLayoutResponse({ type: 'positions', version: 1, positions: [1, 2], settled: true, iteration: 3 })).toBe(false);
  });
});

describe('layout engine', () => {
  it('force layout stays finite and inside the bounds', () => {
    const xy = runToSettled(new LayoutEngine(nodes, edges, bounds, 'force'));
    for (let i = 0; i < nodes.length; i += 1) {
      const p = at(xy, i);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(bounds.width);
    }
  });
  it('layered layout puts prerequisites to the left', () => {
    const xy = runToSettled(new LayoutEngine(nodes, edges, bounds, 'layered'));
    expect(at(xy, 0).x).toBeLessThan(at(xy, 1).x);
    expect(at(xy, 1).x).toBeLessThan(at(xy, 2).x);
  });
  it('pinned nodes do not move', () => {
    const engine = new LayoutEngine(nodes, edges, bounds, 'force', { a: { x: 100, y: 100 } });
    const xy = runToSettled(engine);
    expect(at(xy, 0)).toEqual({ x: 100, y: 100 });
    engine.pin('a', 400, 300);
    engine.unpin('a');
    expect(engine.settled).toBe(false);
  });
  it('arc layout follows arc order along a snaking path', () => {
    const xy = runToSettled(new LayoutEngine(nodes, edges, bounds, 'arc'));
    expect(at(xy, 0).x).toBeLessThan(at(xy, 3).x);
  });
});

describe('controller versioning', () => {
  const init = (version: number) => ({ type: 'init', version, mode: 'force', nodes, edges, bounds, pinned: {} });
  it('ignores stale messages and finishes with settled positions', () => {
    const out: LayoutResponse[] = [];
    const c = new LayoutController((m) => out.push(m));
    expect(c.handle(init(5))).toBe(true);
    c.handle({ type: 'pin', version: 2, id: 'a', x: 1, y: 1 }); // stale: dropped
    for (let i = 0; i < 500 && c.tick(); i += 1);
    expect(out[0]?.type).toBe('ready');
    const last = out[out.length - 1];
    expect(last?.type === 'positions' && last.settled).toBe(true);
    expect(out.every((m) => m.version === 5)).toBe(true);
  });
  it('cancel stops the work', () => {
    const c = new LayoutController(() => undefined);
    c.handle(init(1));
    c.handle({ type: 'cancel', version: 2 });
    expect(c.tick()).toBe(false);
  });
  it('rejects garbage without throwing', () => {
    const out: LayoutResponse[] = [];
    const c = new LayoutController((m) => out.push(m));
    expect(c.handle({ type: 'init' })).toBe(false);
    expect(out[0]?.type).toBe('error');
  });
});