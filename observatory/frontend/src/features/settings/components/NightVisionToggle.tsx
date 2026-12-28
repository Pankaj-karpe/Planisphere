import { Button } from '@/design-system/primitives/Button';
import { useSettingsStore } from '@/state/settingsStore';

export function NightVisionToggle() {
  const isNight = useSettingsStore((s) => s.theme === 'night');
  const toggle = useSettingsStore((s) => s.toggleNight);
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-pressed={isNight} // screen readers announce on/off
      onClick={toggle}
      title="Red-light mode protects your night vision"
    >
      {isNight ? 'Night vision: on' : 'Night vision'}
    </Button>
  );
}