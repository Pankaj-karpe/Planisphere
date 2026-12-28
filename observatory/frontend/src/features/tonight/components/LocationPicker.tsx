import { useState, type FormEvent } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Spinner } from '@/design-system/primitives/Spinner';
import { useGeolocation } from '@/features/tonight/hooks/useGeolocation';
import { useLocationStore } from '@/state/locationStore';

const PRESETS = [
  { label: 'Pune', lat: 18.52, lon: 73.86 },
  { label: 'Mumbai', lat: 19.08, lon: 72.88 },
  { label: 'Delhi', lat: 28.61, lon: 77.21 },
  { label: 'Bengaluru', lat: 12.97, lon: 77.59 },
  { label: 'London', lat: 51.51, lon: -0.13 },
  { label: 'New York', lat: 40.71, lon: -74.01 },
  { label: 'Tokyo', lat: 35.68, lon: 139.69 },
  { label: 'Sydney', lat: -33.87, lon: 151.21 },
  { label: 'Cape Town', lat: -33.92, lon: 18.42 },
] as const;

const inputClass =
  'h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-muted';

export function LocationPicker({ onDone }: { onDone?: () => void }) {
  const place = useLocationStore((s) => s.place);
  const setPlace = useLocationStore((s) => s.setPlace);
  const geo = useGeolocation();
  const [lat, setLat] = useState(place ? String(place.lat) : '');
  const [lon, setLon] = useState(place ? String(place.lon) : '');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (lat.trim() === '' || lon.trim() === '' || !setPlace(Number(lat), Number(lon), 'manual', 'Custom location')) {
      setError('Enter a latitude from -90 to 90 and a longitude from -180 to 180.');
      return;
    }
    setError(null);
    onDone?.();
  };

  return (
    <Card className="space-y-5">
      <div className="space-y-2">
        <Button onClick={() => geo.locate(onDone)} disabled={geo.status === 'locating'} className="w-full sm:w-auto">
          {geo.status === 'locating' ? <Spinner label="Locating" className="h-4 w-4 text-bg" /> : null}
          Use my location
        </Button>
        {geo.message && <p role="alert" className="text-sm text-warning">{geo.message}</p>}
        <p className="text-xs text-muted">Stored only in this browser, rounded to about 1 km.</p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm font-medium">Or enter coordinates</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-xs text-muted">
            Latitude
            <input className={inputClass} inputMode="decimal" placeholder="18.52" value={lat} onChange={(e) => setLat(e.target.value)} />
          </label>
          <label className="space-y-1 text-xs text-muted">
            Longitude
            <input className={inputClass} inputMode="decimal" placeholder="73.86" value={lon} onChange={(e) => setLon(e.target.value)} />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-warning">{error}</p>}
        <Button type="submit" variant="secondary">Set location</Button>
      </form>

      <div className="space-y-2">
        <p className="text-sm font-medium">Quick picks</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.label} size="sm" variant="ghost" className="border border-line"
              onClick={() => {
                setPlace(p.lat, p.lon, 'manual', p.label);
                onDone?.();
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  );
}