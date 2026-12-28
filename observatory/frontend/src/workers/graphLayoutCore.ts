import {
  isLayoutRequest, type Bounds, type LayoutEdge, type LayoutMode, type LayoutNode, type LayoutResponse, type Point,
} from '@/workers/graphLayout.types';

const MAX_ITER = 700;
const MARGIN = 60;
const clampN = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Pure layout maths (no DOM, no worker globals), so it can be unit-tested. */
export class LayoutEngine {
  readonly ids: string[];
  private readonly index = new Map<string, number>();
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly vx: Float64Array;
  private readonly vy: Float64Array;
  private readonly pinned: Uint8Array;
  private readonly tx: Float64Array;
  private readonly ty: Float64Array;
  private readonly links: { a: number; b: number; requires: boolean }[] = [];
  private readonly depth: number[];
  private readonly arc: (number | null)[];
  private maxArc = 1;
  private bounds: Bounds;
  private mode: LayoutMode;
  private iteration = 0;
  private done = false;

  constructor(nodes: LayoutNode[], edges: LayoutEdge[], bounds: Bounds, mode: LayoutMode, pinned: Record<string, Point> = {}) {
    const n = nodes.length;
    this.ids = nodes.map((node) => node.id);
    this.ids.forEach((nodeId, i) => this.index.set(nodeId, i));
    this.bounds = bounds;
    this.mode = mode;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.vx = new Float64Array(n);
    this.vy = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.ty = new Float64Array(n);
    this.pinned = new Uint8Array(n);
    this.arc = nodes.map((node) => node.arcOrder);
    this.maxArc = Math.max(1, ...this.arc.filter((a): a is number => a !== null));
    for (const e of edges) {
      const a = this.index.get(e.from);
      const b = this.index.get(e.to);
      if (a !== undefined && b !== undefined && a !== b) this.links.push({ a, b, requires: e.type === 'requires' });
    }
    // a "requires" edge (a needs b): depth(a) = 1 + depth(b). Relaxation is cycle-safe.
    this.depth = new Array<number>(n).fill(0);
    for (let pass = 0; pass <= n; pass += 1) {
      let changed = false;
      for (const l of this.links) {
        if (l.requires && (this.depth[l.a] ?? 0) < (this.depth[l.b] ?? 0) + 1 && pass < n) {
          this.depth[l.a] = (this.depth[l.b] ?? 0) + 1;
          changed = true;
        }
      }
      if (!changed) break;
    }
    // deterministic spiral start (no randomness, so layouts are reproducible)
    const spread = Math.min(bounds.width, bounds.height) * 0.4;
    for (let i = 0; i < n; i += 1) {
      const r = spread * Math.sqrt((i + 0.5) / Math.max(1, n));
      const a = i * 2.399963;
      this.x[i] = bounds.width / 2 + r * Math.cos(a);
      this.y[i] = bounds.height / 2 + r * Math.sin(a);
    }
    for (const [pid, p] of Object.entries(pinned)) this.pin(pid, p.x, p.y);
    this.computeTargets();
  }

  get settled(): boolean { return this.done; }
  get iterations(): number { return this.iteration; }

  private wake(): void {
    this.iteration = Math.min(this.iteration, MAX_ITER - 300);
    this.done = false;
    this.vx.fill(0);
    this.vy.fill(0);
  }

  private computeTargets(): void {
    const n = this.ids.length;
    const { width: W, height: H } = this.bounds;
    const order = [...Array(n).keys()].sort((p, q) => (this.arc[p] ?? 1e9) - (this.arc[q] ?? 1e9) || p - q);
    if (this.mode === 'arc') {
      const cols = 7;
      const rows = Math.max(1, Math.ceil(n / cols));
      order.forEach((node, slot) => {
        const row = Math.floor(slot / cols);
        const c = slot % cols;
        const col = row % 2 === 0 ? c : cols - 1 - c;
        this.tx[node] = MARGIN + (col * (W - 2 * MARGIN)) / (cols - 1);
        this.ty[node] = MARGIN + (rows === 1 ? 0.5 : row / (rows - 1)) * (H - 2 * MARGIN);
      });
    } else if (this.mode === 'layered') {
      const maxDepth = Math.max(1, ...this.depth);
      const columns = new Map<number, number[]>();
      for (const node of order) {
        const d = this.depth[node] ?? 0;
        const list = columns.get(d) ?? [];
        list.push(node);
        columns.set(d, list);
      }
      for (const [d, list] of columns) {
        list.forEach((node, j) => {
          this.tx[node] = MARGIN + (d * (W - 2 * MARGIN)) / maxDepth;
          this.ty[node] = MARGIN + ((j + 0.5) * (H - 2 * MARGIN)) / list.length;
        });
      }
    }
  }

  setMode(mode: LayoutMode): void { this.mode = mode; this.computeTargets(); this.wake(); }

  setBounds(bounds: Bounds): void {
    const sx = bounds.width / this.bounds.width;
    const sy = bounds.height / this.bounds.height;
    for (let i = 0; i < this.ids.length; i += 1) {
      this.x[i] = (this.x[i] ?? 0) * sx;
      this.y[i] = (this.y[i] ?? 0) * sy;
    }
    this.bounds = bounds;
    this.computeTargets();
    this.wake();
  }

  pin(id: string, x: number, y: number): void {
    const i = this.index.get(id);
    if (i === undefined) return;
    this.pinned[i] = 1;
    this.x[i] = clampN(x, 10, this.bounds.width - 10);
    this.y[i] = clampN(y, 10, this.bounds.height - 10);
    this.wake();
  }

  unpin(id: string | null): void {
    if (id === null) this.pinned.fill(0);
    else {
      const i = this.index.get(id);
      if (i !== undefined) this.pinned[i] = 0;
    }
    this.wake();
  }

  step(iterations: number): number {
    let moved = 0;
    for (let k = 0; k < iterations; k += 1) moved = this.mode === 'force' ? this.forceStep() : this.easeStep();
    this.iteration += iterations;
    this.done = moved < (this.mode === 'force' ? 0.08 : 0.25) || this.iteration >= MAX_ITER;
    return moved;
  }

  private easeStep(): number {
    let moved = 0;
    for (let i = 0; i < this.ids.length; i += 1) {
      if (this.pinned[i]) continue;
      const dx = ((this.tx[i] ?? 0) - (this.x[i] ?? 0)) * 0.2;
      const dy = ((this.ty[i] ?? 0) - (this.y[i] ?? 0)) * 0.2;
      this.x[i] = (this.x[i] ?? 0) + dx;
      this.y[i] = (this.y[i] ?? 0) + dy;
      moved = Math.max(moved, Math.abs(dx), Math.abs(dy));
    }
    return moved;
  }

  private forceStep(): number {
    const n = this.ids.length;
    const { width: W, height: H } = this.bounds;
    const k = Math.sqrt((W * H) / Math.max(1, n)) * 0.55;
    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = (this.x[i] ?? 0) - (this.x[j] ?? 0);
        const dy = (this.y[i] ?? 0) - (this.y[j] ?? 0);
        const d2 = dx * dx + dy * dy + 0.01;
        const rep = (k * k) / d2;
        fx[i] = (fx[i] ?? 0) + dx * rep;
        fy[i] = (fy[i] ?? 0) + dy * rep;
        fx[j] = (fx[j] ?? 0) - dx * rep;
        fy[j] = (fy[j] ?? 0) - dy * rep;
      }
    }
    for (const l of this.links) {
      const dx = (this.x[l.b] ?? 0) - (this.x[l.a] ?? 0);
      const dy = (this.y[l.b] ?? 0) - (this.y[l.a] ?? 0);
      const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
      const rest = l.requires ? k * 0.9 : k * 1.3;
      const pull = ((d - rest) * (l.requires ? 0.06 : 0.025)) / d;
      fx[l.a] = (fx[l.a] ?? 0) + dx * pull;
      fy[l.a] = (fy[l.a] ?? 0) + dy * pull;
      fx[l.b] = (fx[l.b] ?? 0) - dx * pull;
      fy[l.b] = (fy[l.b] ?? 0) - dy * pull;
    }
    const temp = Math.max(0.15, 1 - this.iteration / MAX_ITER);
    let moved = 0;
    for (let i = 0; i < n; i += 1) {
      if (this.pinned[i]) continue;
      fx[i] = (fx[i] ?? 0) + (W / 2 - (this.x[i] ?? 0)) * 0.004;
      fy[i] = (fy[i] ?? 0) + (H / 2 - (this.y[i] ?? 0)) * 0.004;
      const a = this.arc[i];
      if (a !== null && a !== undefined) {
        const target = MARGIN + (a / this.maxArc) * (W - 2 * MARGIN); // gentle left-to-right story order
        fx[i] = (fx[i] ?? 0) + (target - (this.x[i] ?? 0)) * 0.02;
      }
      const cap = 12 * temp + 1;
      this.vx[i] = clampN(((this.vx[i] ?? 0) + (fx[i] ?? 0) * 0.5) * 0.6, -cap, cap);
      this.vy[i] = clampN(((this.vy[i] ?? 0) + (fy[i] ?? 0) * 0.5) * 0.6, -cap, cap);
      this.x[i] = clampN((this.x[i] ?? 0) + (this.vx[i] ?? 0), MARGIN / 2, W - MARGIN / 2);
      this.y[i] = clampN((this.y[i] ?? 0) + (this.vy[i] ?? 0), MARGIN / 2, H - MARGIN / 2);
      moved = Math.max(moved, Math.abs(this.vx[i] ?? 0), Math.abs(this.vy[i] ?? 0));
    }
    return moved;
  }

  positions(): Float32Array {
    const out = new Float32Array(this.ids.length * 2);
    for (let i = 0; i < this.ids.length; i += 1) {
      out[2 * i] = this.x[i] ?? 0;
      out[2 * i + 1] = this.y[i] ?? 0;
    }
    return out;
  }
}

/** Synchronous fallback for browsers without workers. */
export function runToSettled(engine: LayoutEngine, maxChunks = 200): Float32Array {
  for (let i = 0; i < maxChunks && !engine.settled; i += 1) engine.step(10);
  return engine.positions();
}

type Post = (message: LayoutResponse, transfer: Transferable[]) => void;
const CHUNK = 8;

/**
 * Message handling with versioning: a message older than the newest one is ignored,
 * and any newer message restarts the work, so a stale layout never overwrites a fresh one.
 */
export class LayoutController {
  private engine: LayoutEngine | null = null;
  private version = -1;
  private running = false;
  constructor(private readonly post: Post) {}

  /** Returns true if there is work to do (the caller should keep calling tick()). */
  handle(raw: unknown): boolean {
    if (!isLayoutRequest(raw)) {
      this.post({ type: 'error', version: this.version, message: 'Invalid layout request.' }, []);
      return false;
    }
    if (raw.version < this.version) return this.running; // stale
    this.version = raw.version;
    try {
      switch (raw.type) {
        case 'init':
          this.engine = new LayoutEngine(raw.nodes, raw.edges, raw.bounds, raw.mode, raw.pinned);
          this.post({ type: 'ready', version: this.version, ids: this.engine.ids }, []);
          break;
        case 'mode': this.engine?.setMode(raw.mode); break;
        case 'bounds': this.engine?.setBounds(raw.bounds); break;
        case 'pin': this.engine?.pin(raw.id, raw.x, raw.y); break;
        case 'unpin': this.engine?.unpin(raw.id); break;
        case 'cancel':
          this.running = false;
          return false;
      }
    } catch {
      this.post({ type: 'error', version: this.version, message: 'Layout failed.' }, []);
      this.running = false;
      return false;
    }
    this.running = this.engine !== null;
    return this.running;
  }

  /** One slice of work. Returns true if more is needed. */
  tick(): boolean {
    if (!this.running || !this.engine) return false;
    this.engine.step(CHUNK);
    const positions = this.engine.positions();
    this.post(
      { type: 'positions', version: this.version, positions, settled: this.engine.settled, iteration: this.engine.iterations },
      [positions.buffer],
    );
    this.running = !this.engine.settled;
    return this.running;
  }
}