import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { notebookError, useEquipment, useNotebookMutations } from '@/features/notebook/hooks';
import { KIND_TEXT, type EquipmentKind } from '@/features/notebook/types';
import { isSignedIn, useAuthStore } from '@/state/authStore';

const inputClass = 'h-10 rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink';

export function EquipmentProfile() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  const list = useEquipment();
  const { addEquipment, removeEquipment } = useNotebookMutations();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<EquipmentKind>('binoculars');
  const [aperture, setAperture] = useState('');

  if (!signedIn) {
    return <Card><h2 className="text-sm font-semibold">My equipment</h2><p className="mt-1 text-sm text-muted"><Link to="/login?next=/settings" className="text-accent underline underline-offset-2">Sign in</Link> to save your telescope and binoculars for the Field Notebook.</p></Card>;
  }
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const mm = aperture.trim() === '' ? null : Number(aperture);
    if (name.trim() === '' || (mm !== null && (!Number.isInteger(mm) || mm < 1 || mm > 5000))) return;
    addEquipment.mutate({ name: name.trim(), kind, aperture_mm: mm }, { onSuccess: () => { setName(''); setAperture(''); } });
  };
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-semibold">My equipment</h2>
      <ul className="space-y-1">
        {(list.data ?? []).map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
            <span>{e.name} <span className="text-muted">· {KIND_TEXT[e.kind]}{e.apertureMm ? ` · ${e.apertureMm} mm` : ''}</span></span>
            <Button size="sm" variant="ghost" aria-label={`Remove ${e.name}`} disabled={removeEquipment.isPending} onClick={() => removeEquipment.mutate(e.id)}>Remove</Button>
          </li>
        ))}
        {list.isSuccess && list.data.length === 0 && <li className="text-sm text-muted">Nothing yet. Observing with your eyes needs no entry.</li>}
      </ul>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs text-muted">Name<input className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="10x50 binoculars" /></label>
        <label className="space-y-1 text-xs text-muted">Type
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as EquipmentKind)}>
            {(Object.keys(KIND_TEXT) as EquipmentKind[]).map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted">Aperture (mm)<input className={`${inputClass} w-24`} inputMode="numeric" value={aperture} onChange={(e) => setAperture(e.target.value)} placeholder="optional" /></label>
        <Button type="submit" size="sm" variant="secondary" disabled={addEquipment.isPending}>Add</Button>
      </form>
      {(notebookError(addEquipment.error) ?? notebookError(removeEquipment.error)) && <p role="alert" className="text-xs text-warning">{notebookError(addEquipment.error) ?? notebookError(removeEquipment.error)}</p>}
    </Card>
  );
}