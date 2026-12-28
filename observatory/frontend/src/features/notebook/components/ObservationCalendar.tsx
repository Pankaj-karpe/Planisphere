const DAYS = 119; // 17 weeks
const DAY_MS = 86_400_000;

export function ObservationCalendar({ activity }: { activity: Record<string, number> }) {
  const end = Date.now();
  const cells = Array.from({ length: DAYS }, (_, i) => {
    const key = new Date(end - (DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10);
    return { key, n: activity[key] ?? 0 };
  });
  const total = cells.reduce((s, c) => s + c.n, 0);
  return (
    <div className="space-y-2">
      <div role="img" aria-label={`Observation activity over the last 17 weeks: ${total} observations`} className="grid grid-flow-col grid-rows-7 gap-1">
        {cells.map((c) => (
          <span
            key={c.key} title={`${c.key}: ${c.n} observation${c.n === 1 ? '' : 's'}`}
            className="h-3 w-3 rounded-sm border border-line/50"
            style={{ background: c.n === 0 ? 'transparent' : `rgb(var(--c-accent) / ${Math.min(1, 0.35 + c.n * 0.25)})` }}
          />
        ))}
      </div>
      <p className="text-xs text-muted">Last 17 weeks (UTC days). Brighter squares mean more observations.</p>
    </div>
  );
}