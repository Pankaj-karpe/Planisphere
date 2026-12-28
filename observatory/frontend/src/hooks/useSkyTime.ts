import { useEffect, useMemo, useState } from 'react';
import { useTimeStore } from '@/state/timeStore';

/** The current "sky time" as a Date. In live mode it refreshes every `tickMs`. */
export function useSkyTime(tickMs = 30_000): Date {
  const customMs = useTimeStore((s) => s.customMs);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (customMs !== null) return undefined; // user is scrubbing, no ticking needed
    setNow(Date.now()); // returning to live: refresh immediately
    const id = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(id);
  }, [customMs, tickMs]);

  const ms = customMs ?? now;
  return useMemo(() => new Date(ms), [ms]); // same Date object until the time changes
}