import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { SEARCH_PATTERN, searchObjects } from '@/features/objects/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

export interface PickedObject { slug: string | null; name: string }
const QUICK: PickedObject[] = [
  { slug: 'moon', name: 'Moon' }, { slug: 'jupiter', name: 'Jupiter' }, { slug: 'saturn', name: 'Saturn' },
  { slug: 'mars', name: 'Mars' }, { slug: 'venus', name: 'Venus' }, { slug: 'mercury', name: 'Mercury' },
];
export const PLANET_PICKS = QUICK;
const inputClass = 'h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-muted';

export function ObjectPicker({ value, onChange }: { value: PickedObject; onChange: (v: PickedObject) => void }) {
  const [open, setOpen] = useState(false);
  const q = useDebouncedValue(value.name.trim(), 300);
  const enabled = open && value.slug === null && SEARCH_PATTERN.test(q);
  const hits = useQuery({ queryKey: ['nb', 'object-search', q], queryFn: ({ signal }) => searchObjects(q, 6, signal), enabled, staleTime: 60_000 });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick picks">
        {QUICK.map((o) => (
          <Button key={o.slug} size="sm" type="button" variant={value.slug === o.slug ? 'primary' : 'secondary'} aria-pressed={value.slug === o.slug} onClick={() => { onChange(o); setOpen(false); }}>{o.name}</Button>
        ))}
      </div>
      <div className="relative">
        <input
          className={inputClass} value={value.name} maxLength={120} aria-label="Object observed"
          placeholder="Or search: Orion Nebula, M31, Sirius…"
          onFocus={() => setOpen(true)}
          onChange={(e) => { setOpen(true); onChange({ slug: null, name: e.target.value }); }} // typing clears the link
        />
        {enabled && hits.data && hits.data.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-line bg-surface/95 p-1 backdrop-blur-md">
            {hits.data.map((o) => (
              <li key={o.slug}>
                <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => { onChange({ slug: o.slug, name: o.name }); setOpen(false); }}>
                  {o.name} <span className="text-xs text-muted">{o.constellation ?? ''}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted">{value.slug ? `Linked to the catalog (${value.slug}).` : 'Not linked to a catalog object: that is fine, but conditions for the target are only computed when you pick one.'}</p>
    </div>
  );
}