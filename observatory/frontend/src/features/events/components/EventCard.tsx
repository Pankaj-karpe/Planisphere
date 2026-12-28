import { Link } from 'react-router-dom';
import { ApproximateLabel } from '@/design-system/patterns/ApproximateLabel';
import { SpotlightCard } from '@/design-system/patterns/SpotlightCard';
import { Badge } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { downloadIcs } from '@/features/events/ics';
import { relativeTime } from '@/features/events/hooks';
import type { SkyEvent } from '@/features/events/types';
import { useSettingsStore } from '@/state/settingsStore';
import { EQUIPMENT_LABEL } from '@/utils/astro';

export function EventCard({ event }: { event: SkyEvent }) {
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  const when = new Intl.DateTimeFormat(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12, timeZoneName: 'short',
  }).format(new Date(event.start));
  const past = Date.parse(event.start) < Date.now();
  const v = event.visibility;
  const best = v?.bestTime
    ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hour12 }).format(new Date(v.bestTime))
    : null;
  return (
    <SpotlightCard className={`space-y-2 ${past ? 'opacity-75' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={event.importance === 'major' ? 'warning' : 'neutral'}>{event.importance === 'major' ? 'Major event' : 'Regular'}</Badge>
        <Badge tone={past ? 'neutral' : 'accent'}>{past ? `Happened ${relativeTime(event.start)}` : relativeTime(event.start)}</Badge>
        {v && <Badge tone={v.visible ? 'success' : 'neutral'}>{v.visible ? `Visible from here · ${EQUIPMENT_LABEL[v.equipment]}` : 'Not visible from here'}</Badge>}
        {!v && <Badge>Depends on your region</Badge>}
      </div>
      <h3 className="text-lg font-semibold leading-snug">{event.title}</h3>
      <p className="text-xs tabular-nums text-muted">{when}</p>
      <p className="text-sm">{event.description}</p>
      {v && (
        <p className="text-xs text-muted">
          {v.visible && best ? `Best view around ${best}, about ${Math.round(v.altitudeDeg ?? 0)}° above the horizon. ` : ''}{v.note}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!past && <Button size="sm" variant="secondary" onClick={() => downloadIcs([event], `${event.id}.ics`)}>Add reminder to calendar</Button>}
        {event.body && <Link to={`/objects/${event.body}`} className="text-sm text-accent underline underline-offset-2">About {event.body}</Link>}
        <ApproximateLabel label="approximate" />
      </div>
    </SpotlightCard>
  );
}