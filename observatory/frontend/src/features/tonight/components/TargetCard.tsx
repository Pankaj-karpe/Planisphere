import { Link } from 'react-router-dom';
import { ApproximateLabel } from '@/design-system/patterns/ApproximateLabel';
import { Badge } from '@/design-system/primitives/Badge';
import { Card } from '@/design-system/primitives/Card';
import { useSettingsStore } from '@/state/settingsStore';
import type { SkyTarget } from '@/types/sky';
import { EQUIPMENT_LABEL, compassDirection } from '@/utils/astro';
import { formatAngle, formatClock, formatMagnitude } from '@/utils/format';

export function TargetCard({ target }: { target: SkyTarget }) {
  const hour12 = useSettingsStore((s) => s.clock) === '12h';
  return (
    <Link to={`/objects/${target.slug}`} className="block rounded-2xl">
      <Card className="lift h-full space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium">{target.name}</h3>
          <Badge tone="accent">{EQUIPMENT_LABEL[target.equipment]}</Badge>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-xs">
          <div><dt className="text-muted">Best at</dt><dd className="text-sm">{formatClock(target.best_time, hour12)}</dd></div>
          <div><dt className="text-muted">Look</dt><dd className="text-sm">{compassDirection(target.azimuth_deg)}, {formatAngle(target.altitude_deg)} up</dd></div>
          <div><dt className="text-muted">Magnitude</dt><dd className="text-sm">{formatMagnitude(target.magnitude)}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <ApproximateLabel label={target.equipment_label} />
          {target.moon_interference && <Badge tone="warning" title="The Moon is up, bright and close to this object.">Moon glare</Badge>}
        </div>
      </Card>
    </Link>
  );
}