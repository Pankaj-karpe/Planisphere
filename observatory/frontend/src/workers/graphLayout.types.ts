export type LayoutMode = 'force' | 'layered' | 'arc';
export interface LayoutNode { id: string; level: number; arcOrder: number | null }
export interface LayoutEdge { from: string; to: string; type: string }
export interface Bounds { width: number; height: number }
export interface Point { x: number; y: number }

export type LayoutRequest =
  | { type: 'init'; version: number; mode: LayoutMode; nodes: LayoutNode[]; edges: LayoutEdge[]; bounds: Bounds; pinned: Record<string, Point> }
  | { type: 'mode'; version: number; mode: LayoutMode }
  | { type: 'bounds'; version: number; bounds: Bounds }
  | { type: 'pin'; version: number; id: string; x: number; y: number }
  | { type: 'unpin'; version: number; id: string | null } // null = release every node
  | { type: 'cancel'; version: number };

export type LayoutResponse =
  | { type: 'ready'; version: number; ids: string[] }
  | { type: 'positions'; version: number; positions: Float32Array; settled: boolean; iteration: number }
  | { type: 'error'; version: number; message: string };

export type Unversioned<T> = T extends unknown ? Omit<T, 'version'> : never;

export const MAX_NODES = 500;
export const MAX_EDGES = 5000;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

export const isLayoutMode = (v: unknown): v is LayoutMode => v === 'force' || v === 'layered' || v === 'arc';
const isBounds = (v: unknown): v is Bounds =>
  isRec(v) && fin(v.width) && fin(v.height) && v.width >= 100 && v.height >= 100 && v.width <= 20_000 && v.height <= 20_000;

export function isLayoutRequest(v: unknown): v is LayoutRequest {
  if (!isRec(v) || !fin(v.version) || typeof v.type !== 'string') return false;
  switch (v.type) {
    case 'init':
      return (
        isLayoutMode(v.mode) && isBounds(v.bounds) &&
        Array.isArray(v.nodes) && v.nodes.length <= MAX_NODES &&
        v.nodes.every((n) => isRec(n) && id(n.id) && fin(n.level) && (n.arcOrder === null || fin(n.arcOrder))) &&
        Array.isArray(v.edges) && v.edges.length <= MAX_EDGES &&
        v.edges.every((e) => isRec(e) && id(e.from) && id(e.to) && typeof e.type === 'string' && e.type.length <= 16) &&
        isRec(v.pinned) &&
        Object.values(v.pinned).every((p) => isRec(p) && fin(p.x) && fin(p.y))
      );
    case 'mode': return isLayoutMode(v.mode);
    case 'bounds': return isBounds(v.bounds);
    case 'pin': return id(v.id) && fin(v.x) && fin(v.y);
    case 'unpin': return v.id === null || id(v.id);
    case 'cancel': return true;
    default: return false;
  }
}

export function isLayoutResponse(v: unknown): v is LayoutResponse {
  if (!isRec(v) || !fin(v.version) || typeof v.type !== 'string') return false;
  if (v.type === 'ready') return Array.isArray(v.ids);
  if (v.type === 'positions') return v.positions instanceof Float32Array && typeof v.settled === 'boolean' && fin(v.iteration);
  return v.type === 'error' && typeof v.message === 'string';
}