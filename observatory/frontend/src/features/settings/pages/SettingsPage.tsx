import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { NightVisionToggle } from '@/features/settings/components/NightVisionToggle';
import { EquipmentProfile } from '@/features/settings/components/EquipmentProfile';
import { useLocationStore } from '@/state/locationStore';
import { useSettingsStore, type SettingsValues } from '@/state/settingsStore';

interface Option<T extends string> {
  value: T;
  label: string;
}

function Field<T extends string>(props: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 py-3">
      <span className="text-sm">{props.label}</span>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as T)}
        className="h-10 rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink"
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const QUALITY: Option<SettingsValues['quality']>[] = [
  { value: 'auto', label: 'Auto (recommended)' },
  { value: 'low', label: 'Low (saves battery)' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];
const MOTION: Option<SettingsValues['motion']>[] = [
  { value: 'system', label: 'Follow my device' },
  { value: 'reduce', label: 'Reduce motion' },
  { value: 'full', label: 'Full motion' },
];
const CLOCK: Option<SettingsValues['clock']>[] = [
  { value: '24h', label: '24-hour' },
  { value: '12h', label: '12-hour' },
];

export default function SettingsPage() {
  const s = useSettingsStore();
  const place = useLocationStore((state) => state.place);
  const clearPlace = useLocationStore((state) => state.clear);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card className="divide-y divide-line/60">
        <div className="flex items-center justify-between gap-4 py-3">
          <div>
            <p className="text-sm">Night vision</p>
            <p className="text-xs text-muted">Red-only colors so your eyes stay dark-adapted.</p>
          </div>
          <NightVisionToggle />
        </div>
        <Field label="Graphics quality" value={s.quality} options={QUALITY} onChange={s.setQuality} />
        <Field label="Motion" value={s.motion} options={MOTION} onChange={s.setMotion} />
        <Field label="Clock" value={s.clock} options={CLOCK} onChange={s.setClock} />
      </Card>

      <EquipmentProfile />

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">Privacy</h2>
        <p className="text-sm text-muted">
          Your location is stored only in this browser, rounded to about 1 km.
        </p>
        <div className="flex gap-3">
          <Button variant="secondary" size="sm" disabled={!place} onClick={clearPlace}>
            Forget my location
          </Button>
          <Button variant="ghost" size="sm" onClick={s.reset}>
            Reset settings
          </Button>
        </div>
      </Card>
    </div>
  );
}