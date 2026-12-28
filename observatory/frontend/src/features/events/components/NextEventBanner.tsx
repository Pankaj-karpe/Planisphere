import { Link } from 'react-router-dom';
import { Badge } from '@/design-system/primitives/Badge';
import { headline, relativeTime, useEvents } from '@/features/events/hooks';
import { useLocationStore } from '@/state/locationStore';

export function NextEventBanner() {
  const place = useLocationStore((s) => s.place);
  const q = useEvents(place);
  const e = q.data ? headline(q.data) : null;
  if (!e) return null;
  const past = Date.parse(e.start) < Date.now();
  return (
    <Link to="/events" className="block rounded-2xl border border-warning/50 bg-warning/10 p-4 backdrop-blur-sm hover:border-warning">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">{past ? 'Just happened' : 'Coming up'}</Badge>
        <span className="font-medium">{e.title}</span>
        <span className="text-sm text-muted">{relativeTime(e.start)}</span>
        {e.visibility?.visible && <Badge tone="success">Visible from here</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">See all upcoming events →</p>
    </Link>
  );
}