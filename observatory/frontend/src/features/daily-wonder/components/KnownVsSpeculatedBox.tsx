
import { ApproximateLabel } from '@/design-system/patterns/ApproximateLabel';
import { Card } from '@/design-system/primitives/Card';

export function KnownVsSpeculatedBox({ known, speculated }: { known: string[]; speculated: string[] }) {
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Known vs. speculated</h2>
        <ApproximateLabel label="ai_written" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-success">Known</h3>
          {known.length === 0 ? <p className="text-sm text-muted">Nothing major.</p> : (
            <ul className="list-disc space-y-1 pl-5 text-sm">{known.map((k) => <li key={k}>{k}</li>)}</ul>
          )}
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-warning">Speculated</h3>
          {speculated.length === 0 ? <p className="text-sm text-muted">Nothing major.</p> : (
            <ul className="list-disc space-y-1 pl-5 text-sm">{speculated.map((s) => <li key={s}>{s}</li>)}</ul>
          )}
        </div>
      </div>
      <p className="text-[11px] text-muted">This split was written by an AI from the source and can be wrong. Check the original.</p>
    </Card>
  );
}