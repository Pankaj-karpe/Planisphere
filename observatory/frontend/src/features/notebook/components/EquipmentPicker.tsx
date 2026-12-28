import { Link } from 'react-router-dom';
import { KIND_TEXT } from '@/features/notebook/types';
import { useEquipment } from '@/features/notebook/hooks';

export function EquipmentPicker({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const q = useEquipment();
  return (
    <div className="space-y-1">
      <select
        aria-label="Equipment" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        className="h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink"
      >
        <option value="">Not recorded</option>
        {(q.data ?? []).map((e) => <option key={e.id} value={e.id}>{e.name} ({KIND_TEXT[e.kind]})</option>)}
      </select>
      <p className="text-xs text-muted">Add your telescope or binoculars in <Link to="/settings" className="text-accent underline underline-offset-2">Settings</Link>.</p>
    </div>
  );
}