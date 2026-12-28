import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Spinner } from '@/design-system/primitives/Spinner';
import { EquipmentPicker } from '@/features/notebook/components/EquipmentPicker';
import { ObjectPicker, type PickedObject } from '@/features/notebook/components/ObjectPicker';
import { localInputToIso, toLocalInputValue, validateEntry } from '@/features/notebook/format';
import { notebookError, useNotebookMutations } from '@/features/notebook/hooks';
import { useLocationStore } from '@/state/locationStore';

const inputClass = 'h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink';

export function EntryForm({ initial }: { initial: PickedObject }) {
  const navigate = useNavigate();
  const place = useLocationStore((s) => s.place);
  const { create } = useNotebookMutations();
  const [obj, setObj] = useState<PickedObject>(initial);
  const [when, setWhen] = useState(() => toLocalInputValue(new Date()));
  const [equipmentId, setEquipmentId] = useState<number | null>(null);
  const [seeing, setSeeing] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const whenIso = localInputToIso(when);
    const problem = validateEntry({ name: obj.name, whenIso, hasPlace: place !== null, notes, nowMs: Date.now() });
    if (problem || !place || !whenIso) { setError(problem ?? 'Set your location first.'); return; }
    setError(null);
    create.mutate(
      { object_name: obj.name.trim(), object_slug: obj.slug, observed_at: whenIso, lat: place.lat, lon: place.lon, equipment_id: equipmentId, seeing, notes },
      { onSuccess: (log) => navigate(`/notebook/${log.id}`) },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card className="space-y-4">
        <div className="space-y-1"><h2 className="text-sm font-medium">What did you observe?</h2><ObjectPicker value={obj} onChange={setObj} /></div>
        <label className="block space-y-1 text-sm">When (your local time)
          <input type="datetime-local" className={inputClass} value={when} max={toLocalInputValue(new Date())} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <div className="space-y-1"><h2 className="text-sm font-medium">Equipment</h2><EquipmentPicker value={equipmentId} onChange={setEquipmentId} /></div>
        <label className="block space-y-1 text-sm">Seeing (how steady and clear the sky was)
          <select className={inputClass} value={seeing ?? ''} onChange={(e) => setSeeing(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Not rated</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} {n === 1 ? '(poor)' : n === 5 ? '(excellent)' : ''}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">Notes
          <textarea className="min-h-[7rem] w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you see? Colours, details, how it felt…" />
        </label>
        <p className="text-xs text-muted">
          {place ? `Place: ${place.label ?? 'Your location'} (${place.lat}, ${place.lon}), rounded to about 1 km.` : <>No location set. <Link to="/tonight" className="text-accent underline underline-offset-2">Set it on the Tonight page</Link>.</>}
        </p>
      </Card>
      {(error ?? notebookError(create.error)) && <p role="alert" className="text-sm text-warning">{error ?? notebookError(create.error)}</p>}
      <Button type="submit" disabled={create.isPending}>{create.isPending && <Spinner label="Saving" className="h-4 w-4 text-bg" />}Save observation</Button>
    </form>
  );
}