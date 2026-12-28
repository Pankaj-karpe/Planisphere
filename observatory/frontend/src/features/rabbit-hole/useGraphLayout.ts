import { useCallback, useEffect, useRef, useState } from 'react';
import type { GraphEdge, GraphNode } from '@/features/rabbit-hole/types';
import {
  isLayoutResponse, type LayoutMode, type LayoutRequest, type Point, type Unversioned,
} from '@/workers/graphLayout.types';
import { LayoutEngine, runToSettled } from '@/workers/graphLayoutCore';

export const WORLD = { width: 1400, height: 900 } as const;

export interface LayoutPositions { ids: string[]; index: Map<string, number>; xy: Float32Array }

/** Runs the layout in a Web Worker (sync fallback), so pan and zoom never wait for it. */
export function useGraphLayout(nodes: GraphNode[], edges: GraphEdge[], mode: LayoutMode, onFrame: () => void) {
  const posRef = useRef<LayoutPositions | null>(null);
  const settledRef = useRef(false);
  const [settled, setSettled] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const engineRef = useRef<LayoutEngine | null>(null);
  const versionRef = useRef(0);
  const pinnedRef = useRef<Record<string, Point>>({});
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  const apply = useCallback((ids: string[], xy: Float32Array, done: boolean) => {
    const prev = posRef.current;
    const index = prev && prev.ids === ids ? prev.index : new Map(ids.map((id, i) => [id, i] as const));
    posRef.current = { ids, index, xy };
    settledRef.current = done;
    setSettled(done);
    frameRef.current();
  }, []);

  const send = useCallback((msg: Unversioned<LayoutRequest>) => {
    versionRef.current += 1;
    const full = { ...msg, version: versionRef.current } as LayoutRequest;
    workerRef.current?.postMessage(full);
  }, []);

  useEffect(() => {
    if (typeof Worker === 'undefined') return undefined;
    let worker: Worker;
    try {
      worker = new Worker(new URL('../../workers/graphLayout.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return undefined;
    }
    let ids: string[] = [];
    worker.onmessage = (e: MessageEvent<unknown>) => {
      const msg = e.data;
      if (!isLayoutResponse(msg) || msg.version < versionRef.current) return; // stale or invalid
      if (msg.type === 'ready') ids = msg.ids;
      else if (msg.type === 'positions') apply(ids, msg.positions, msg.settled);
    };
    worker.onerror = () => {
      workerRef.current = null; // fall back to the synchronous engine on the next init
    };
    workerRef.current = worker;
    return () => {
      versionRef.current += 1;
      worker.postMessage({ type: 'cancel', version: versionRef.current });
      worker.terminate();
      workerRef.current = null;
    };
  }, [apply]);

  useEffect(() => {
    const layoutNodes = nodes.map((n) => ({ id: n.slug, level: n.level, arcOrder: n.arc_order }));
    const layoutEdges = edges.map((e) => ({ from: e.from_slug, to: e.to_slug, type: e.type }));
    if (layoutNodes.length === 0) return;
    if (workerRef.current) {
      send({ type: 'init', mode: modeRef.current, nodes: layoutNodes, edges: layoutEdges, bounds: WORLD, pinned: pinnedRef.current });
    } else {
      const engine = new LayoutEngine(layoutNodes, layoutEdges, WORLD, modeRef.current, pinnedRef.current);
      engineRef.current = engine;
      apply(engine.ids, runToSettled(engine), true);
    }
  }, [nodes, edges, send, apply]);

  useEffect(() => {
    if (workerRef.current) send({ type: 'mode', mode });
    else if (engineRef.current) {
      engineRef.current.setMode(mode);
      apply(engineRef.current.ids, runToSettled(engineRef.current), true);
    }
  }, [mode, send, apply]);

  const pin = useCallback((id: string, x: number, y: number) => {
    pinnedRef.current = { ...pinnedRef.current, [id]: { x, y } };
    if (workerRef.current) send({ type: 'pin', id, x, y });
    else if (engineRef.current) {
      engineRef.current.pin(id, x, y);
      apply(engineRef.current.ids, runToSettled(engineRef.current), true);
    }
  }, [send, apply]);

  const unpin = useCallback((id: string | null) => {
    if (id === null) pinnedRef.current = {};
    else {
      const { [id]: _removed, ...rest } = pinnedRef.current;
      pinnedRef.current = rest;
    }
    if (workerRef.current) send({ type: 'unpin', id });
    else if (engineRef.current) {
      engineRef.current.unpin(id);
      apply(engineRef.current.ids, runToSettled(engineRef.current), true);
    }
  }, [send, apply]);

  return { posRef, settledRef, settled, pin, unpin };
}