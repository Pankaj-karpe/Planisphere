import { Link } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Reveal } from '@/design-system/patterns/Reveal';
import { Card } from '@/design-system/primitives/Card';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { ObservationCalendar } from '@/features/notebook/components/ObservationCalendar';
import { SuggestionList } from '@/features/notebook/components/SuggestionList';
import { useProfile } from '@/features/notebook/hooks';
import { KIND_TEXT, type EquipmentKind } from '@/features/notebook/types';

const KIND_NAMES: Record<string, string> = { planet: 'Planets', moon: 'Moon', star: 'Stars', deep_sky: 'Deep-sky objects', other: 'Other' };

function Stat({ label, value }: { label: string; value: string | number }) {
  return <Card className="space-y-1 p-4"><p className="text-xs uppercase tracking-wide text-muted">{label}</p><p className="text-2xl font-semibold tabular-nums">{value}</p></Card>;
}
function Bars({ data, names }: { data: Record<string, number>; names: (k: string) => string }) {
  const max = Math.max(1, ...Object.values(data));
  return (
    <ul className="space-y-2">
      {Object.entries(data).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
        <li key={k} className="text-sm"><div className="flex justify-between"><span>{names(k)}</span><span className="tabular-nums text-muted">{n}</span></div>
          <div className="h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(n / max) * 100}%` }} /></div></li>
      ))}
    </ul>
  );
}

export default function LearningProfilePage() {
  const q = useProfile();
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) return <EmptyState title="Couldn't load your profile" description="The server could not be reached." />;
  const p = q.data;
  return (
    <div className="space-y-6">
      <Link to="/notebook" className="text-sm text-muted hover:text-ink">← Field Notebook</Link>
      <Reveal><h1 className="text-2xl font-semibold">My learning profile</h1><p className="text-sm text-muted">Built from your notebook. It decides what the assistant and the tutor suggest next.</p></Reveal>
      <div className="grid gap-3 sm:grid-cols-3"><Stat label="Observations" value={p.total} /><Stat label="Different objects" value={p.distinctObjects} /><Stat label="Nights observed" value={p.daysObserved} /></div>
      <Card className="space-y-3"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Activity</h2><ObservationCalendar activity={p.activity} /></Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">What you have seen</h2>
          {Object.keys(p.byKind).length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : <Bars data={p.byKind} names={(k) => KIND_NAMES[k] ?? k} />}</Card>
        <Card className="space-y-3"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">How you observe</h2>
          {Object.keys(p.byEquipment).length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : <Bars data={p.byEquipment} names={(k) => KIND_TEXT[k as EquipmentKind] ?? 'Not recorded'} />}</Card>
      </div>
      {p.topObjects.length > 0 && <Card className="space-y-2"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Most observed</h2><ol className="list-decimal space-y-1 pl-5 text-sm">{p.topObjects.map((o) => <li key={o.name}>{o.name} <span className="text-muted">× {o.count}</span></li>)}</ol></Card>}
      <section className="space-y-2"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Suggested next steps</h2><SuggestionList items={p.suggestions} /></section>
    </div>
  );
}