import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';
import { Badge } from '@/design-system/primitives/Badge';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { AutoConditionsCard } from '@/features/notebook/components/AutoConditionsCard';
import { EquipmentPicker } from '@/features/notebook/components/EquipmentPicker';
import { formatWhen } from '@/features/notebook/format';
import { notebookError, useLog, useNotebookMutations } from '@/features/notebook/hooks';
import type { LogEntry } from '@/features/notebook/types';
import { ApiError } from '@/services/apiClient';

function Editor({ log }: { log: LogEntry }) {
  const navigate = useNavigate();
  const { update, remove } = useNotebookMutations();
  const [notes, setNotes] = useState(log.notes);
  const [seeing, setSeeing] = useState<number | null>(log.seeing);
  const [equipmentId, setEquipmentId] = useState<number | null>(log.equipment?.id ?? null);
  const [confirming, setConfirming] = useState(false);
  const error = notebookError(update.error) ?? notebookError(remove.error);
  return (
    <Card className="space-y-3">
      <label className="block space-y-1 text-sm">Notes
        <textarea className="min-h-[7rem] w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">Seeing
        <select className="h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink" value={seeing ?? ''} onChange={(e) => setSeeing(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Not rated</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <EquipmentPicker value={equipmentId} onChange={setEquipmentId} />
      {error && <p role="alert" className="text-sm text-warning">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={update.isPending} onClick={() => update.mutate({ id: log.id, notes, seeing, equipment_id: equipmentId })}>{update.isSuccess ? 'Saved' : 'Save changes'}</Button>
        {confirming ? (
          <>
            <Button variant="secondary" disabled={remove.isPending} onClick={() => remove.mutate(log.id, { onSuccess: () => navigate('/notebook', { replace: true }) })}>Yes, delete it</Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button>
          </>
        ) : <Button variant="ghost" onClick={() => setConfirming(true)}>Delete</Button>}
      </div>
    </Card>
  );
}

export default function EntryDetailPage() {
  const { id = '' } = useParams();
  const n = /^\d{1,10}$/.test(id) ? Number(id) : 0;
  const q = useLog(n);
  if (n < 1) return <EmptyState title="Invalid entry" description="That address isn't a valid entry." />;
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) {
    const missing = q.error instanceof ApiError && q.error.status === 404;
    return <EmptyState title={missing ? 'Entry not found' : "Couldn't load this entry"} description={missing ? 'It may have been deleted.' : 'The server could not be reached.'} action={<Link to="/notebook" className="text-accent underline underline-offset-4">Back to the notebook</Link>} />;
  }
  const log = q.data;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/notebook" className="text-sm text-muted hover:text-ink">← Field Notebook</Link>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{log.objectName}</h1>
        <p className="text-sm text-muted">{formatWhen(log.observedAt)} · {log.lat}, {log.lon}</p>
        <div className="flex flex-wrap gap-2">
          {log.objectSlug && <Link to={log.objectSlug === 'moon' || log.objectSlug.length > 0 ? `/objects/${log.objectSlug}` : '#'} className="text-sm text-accent underline underline-offset-2">Open in the catalog</Link>}
          {log.conditions.sky && <Badge>{log.conditions.sky}</Badge>}
        </div>
      </div>
      <AutoConditionsCard c={log.conditions} />
      <Editor key={log.id} log={log} />
    </div>
  );
}