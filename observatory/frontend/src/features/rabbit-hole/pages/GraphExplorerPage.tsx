import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Reveal } from '@/design-system/patterns/Reveal';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge, type BadgeTone } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { searchConcepts } from '@/features/rabbit-hole/api';
import { GraphCanvas } from '@/features/rabbit-hole/components/GraphCanvas';
import { filterNodes, nodeStates, type NodeState } from '@/features/rabbit-hole/graphHelpers';
import { useGraph, useProgressState } from '@/features/rabbit-hole/hooks';
import { SEARCH_RE, type GraphEdge, type GraphNode } from '@/features/rabbit-hole/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { LayoutMode } from '@/workers/graphLayout.types';

const EMPTY_NODES: GraphNode[] = [];
const EMPTY_EDGES: GraphEdge[] = [];
const MODES: { id: LayoutMode; label: string }[] = [
  { id: 'layered', label: 'By prerequisites' }, { id: 'arc', label: 'Story order' }, { id: 'force', label: 'Free-form' },
];
const STATE_TEXT: Record<NodeState, string> = { completed: 'Completed', unlocked: 'Ready to learn', locked: 'Locked' };
const STATE_TONE: Record<NodeState, BadgeTone> = { completed: 'success', unlocked: 'accent', locked: 'neutral' };

export default function GraphExplorerPage() {
  const navigate = useNavigate();
  const graph = useGraph();
  const progress = useProgressState();
  const [mode, setMode] = useState<LayoutMode>('layered');
  const [view, setView] = useState<'map' | 'list'>('map');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const nodes = graph.data?.nodes ?? EMPTY_NODES;
  const edges = graph.data?.edges ?? EMPTY_EDGES;

  const debounced = useDebouncedValue(query.trim(), 300);
  const validQuery = SEARCH_RE.test(debounced);
  const hits = useQuery({
    queryKey: ['rh', 'search', debounced],
    queryFn: ({ signal }) => searchConcepts(debounced, 8, signal),
    enabled: validQuery,
    staleTime: 60_000,
  });

  const states = useMemo(() => nodeStates(nodes, edges, progress.completed), [nodes, edges, progress.completed]);
  const highlight = useMemo(() => {
    if (!query.trim()) return undefined;
    if (validQuery && hits.data) return new Set(hits.data.map((h) => h.slug));
    return new Set(filterNodes(nodes, query).map((n) => n.slug));
  }, [query, validQuery, hits.data, nodes]);
  const sel = nodes.find((n) => n.slug === selected) ?? null;
  const selState = sel ? (states.get(sel.slug) ?? 'locked') : null;
  const ordered = useMemo(() => [...nodes].sort((a, b) => (a.arc_order ?? 999) - (b.arc_order ?? 999)), [nodes]);

  if (graph.isPending) return <Skeleton className="h-[70dvh]" />;
  if (graph.isError) {
    return <EmptyState title="Couldn't load the concept map" description="The server could not be reached." action={<Button onClick={() => void graph.refetch()}>Try again</Button>} />;
  }

  return (
    <div className="space-y-4">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Rabbit Hole</h1>
            <p className="text-sm text-muted">
              {nodes.length} connected ideas, from light and gravity to gravitational waves.
              {progress.signedIn ? ` ${progress.completed.size} completed.` : ' Sign in to track progress and unlock concepts.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/rabbit-hole/paths/arc" className="inline-flex h-9 items-center rounded-xl border border-line px-3 text-sm hover:border-accent/60">Full story arc</Link>
            <Link to="/scale" className="inline-flex h-9 items-center rounded-xl border border-line px-3 text-sm hover:border-accent/60">How big is it?</Link>
          </div>
        </div>
      </Reveal>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <input
            type="search" value={query} maxLength={50} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search concepts: pulsar, spectra…" aria-label="Search concepts"
            className="h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-muted"
          />
          {validQuery && hits.data && hits.data.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-line bg-surface/95 p-1 backdrop-blur-md">
              {hits.data.slice(0, 6).map((h) => (
                <li key={h.slug}><Link to={`/rabbit-hole/${h.slug}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-surface-2">{h.title}</Link></li>
              ))}
            </ul>
          )}
        </div>
        <div role="group" aria-label="Layout" className="flex gap-1 rounded-xl border border-line p-1">
          {MODES.map((m) => (
            <Button key={m.id} size="sm" variant={mode === m.id ? 'primary' : 'ghost'} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</Button>
          ))}
        </div>
        <div role="group" aria-label="View" className="flex gap-1 rounded-xl border border-line p-1">
          <Button size="sm" variant={view === 'map' ? 'primary' : 'ghost'} aria-pressed={view === 'map'} onClick={() => setView('map')}>Map</Button>
          <Button size="sm" variant={view === 'list' ? 'primary' : 'ghost'} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</Button>
        </div>
      </div>

      {view === 'map' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="relative h-[68dvh] min-h-[420px] overflow-hidden rounded-2xl border border-line/60 bg-bg/60">
            <GraphCanvas
              nodes={nodes} edges={edges} states={states} mode={mode} selected={selected} highlight={highlight}
              onSelect={setSelected} onOpen={(slug) => navigate(`/rabbit-hole/${slug}`)}
            />
          </div>
          <div className="space-y-3">
            <SpotlightCard className="space-y-2">
              {sel && selState ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={STATE_TONE[selState]}>{STATE_TEXT[selState]}</Badge>
                    <Badge>Level {sel.level}</Badge>
                  </div>
                  <h2 className="text-lg font-semibold">{sel.title}</h2>
                  <p className="text-sm text-muted">{sel.summary}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link to={`/rabbit-hole/${sel.slug}`} className="inline-flex h-9 items-center rounded-xl bg-accent px-3 text-sm font-medium text-bg">Open page</Link>
                    <Link to={`/rabbit-hole/paths/${sel.slug}`} className="inline-flex h-9 items-center rounded-xl border border-line px-3 text-sm">Learning path</Link>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">Select a concept on the map to see its summary. Double-click to open it.</p>
              )}
            </SpotlightCard>
            <SpotlightCard className="space-y-1 text-xs text-muted">
              <p><span className="text-accent">●</span> Ready to learn · <span className="text-success">●</span> Completed · ○ Locked (dashed)</p>
              <p>Solid arrows point from a prerequisite to the concept that needs it. Dashed lines show other relations.</p>
              <p>Drag the background to pan, scroll to zoom, and drag a concept to pin it in place.</p>
            </SpotlightCard>
          </div>
        </div>
      ) : (
        <ol className="grid gap-2 sm:grid-cols-2">
          {ordered.map((n) => {
            const st = states.get(n.slug) ?? 'locked';
            return (
              <li key={n.slug}>
                <Link to={`/rabbit-hole/${n.slug}`} className="block">
                  <SpotlightCard className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{n.title}</span>
                      <Badge tone={STATE_TONE[st]}>{STATE_TEXT[st]}</Badge>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted">{n.summary}</p>
                  </SpotlightCard>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}