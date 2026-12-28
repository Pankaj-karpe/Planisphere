import type { GraphEdge, GraphNode } from '@/features/rabbit-hole/types';

export type NodeState = 'completed' | 'unlocked' | 'locked';

/** slug -> its direct prerequisites. An edge "a requires b" is stored as from=a, to=b. */
export function requiresMap(edges: readonly GraphEdge[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type !== 'requires') continue;
    const list = map.get(e.from_slug) ?? [];
    list.push(e.to_slug);
    map.set(e.from_slug, list);
  }
  return map;
}

export function missingPrerequisites(slug: string, edges: readonly GraphEdge[], completed: ReadonlySet<string>): string[] {
  return (requiresMap(edges).get(slug) ?? []).filter((p) => !completed.has(p));
}

/** Same rule the server enforces: a concept can be completed only when every prerequisite is. */
export const canComplete = (slug: string, edges: readonly GraphEdge[], completed: ReadonlySet<string>): boolean =>
  missingPrerequisites(slug, edges, completed).length === 0;

export function nodeStates(
  nodes: readonly GraphNode[], edges: readonly GraphEdge[], completed: ReadonlySet<string>,
): Map<string, NodeState> {
  const prereqs = requiresMap(edges);
  const out = new Map<string, NodeState>();
  for (const n of nodes) {
    if (completed.has(n.slug)) out.set(n.slug, 'completed');
    else out.set(n.slug, (prereqs.get(n.slug) ?? []).every((p) => completed.has(p)) ? 'unlocked' : 'locked');
  }
  return out;
}

export function filterNodes(nodes: readonly GraphNode[], query: string): GraphNode[] {
  const q = query.trim().toLowerCase();
  return q ? nodes.filter((n) => n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q)) : [...nodes];
}

export const trustLabel = (status: string): 'reviewed' | 'ai_written' => (status === 'reviewed' ? 'reviewed' : 'ai_written');