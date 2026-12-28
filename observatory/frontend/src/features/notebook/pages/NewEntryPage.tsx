import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Skeleton } from '@/design-system/primitives/Skeleton';
import { getObject, SLUG_PATTERN } from '@/features/objects/api';
import { EntryForm } from '@/features/notebook/components/EntryForm';
import { PLANET_PICKS, type PickedObject } from '@/features/notebook/components/ObjectPicker';

export default function NewEntryPage() {
  const [params] = useSearchParams();
  const raw = params.get('object') ?? '';
  const slug = SLUG_PATTERN.test(raw) && raw.length <= 80 ? raw : null;
  const quick = PLANET_PICKS.find((p) => p.slug === slug);
  const lookup = useQuery({ queryKey: ['nb', 'prefill', slug], enabled: slug !== null && !quick, queryFn: ({ signal }) => getObject(slug as string, signal), retry: false });

  let initial: PickedObject = { slug: null, name: '' };
  if (quick) initial = quick;
  else if (lookup.data) initial = { slug: lookup.data.slug, name: lookup.data.name };
  const waiting = slug !== null && !quick && lookup.isPending;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link to="/notebook" className="text-sm text-muted hover:text-ink">← Field Notebook</Link>
      <h1 className="text-2xl font-semibold">New observation</h1>
      {waiting ? <Skeleton className="h-96" /> : <EntryForm key={initial.slug ?? 'blank'} initial={initial} />}
    </div>
  );
}