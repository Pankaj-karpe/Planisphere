import { Link } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { progressErrorText, useSetProgress } from '@/features/rabbit-hole/hooks';
import type { ConceptLink } from '@/features/rabbit-hole/types';

interface Props {
  slug: string;
  prerequisites: ConceptLink[];
  completed: ReadonlySet<string>;
  signedIn: boolean;
}

export function ProgressControls({ slug, prerequisites, completed, signedIn }: Props) {
  const mutation = useSetProgress();
  if (!signedIn) {
    return (
      <p className="text-sm text-muted">
        <Link to={`/login?next=/rabbit-hole/${slug}`} className="text-accent underline underline-offset-2">Sign in</Link>{' '}
        to save your progress and unlock the next concepts.
      </p>
    );
  }
  const missing = prerequisites.filter((p) => !completed.has(p.slug));
  const done = completed.has(slug);
  const error = progressErrorText(mutation.error);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={done || missing.length > 0 || mutation.isPending}
          onClick={() => mutation.mutate({ slug, action: 'completed' })}
        >
          {done ? 'Completed' : 'Mark complete'}
        </Button>
        <Button variant="secondary" disabled={done || mutation.isPending} onClick={() => mutation.mutate({ slug, action: 'seen' })}>
          Mark as seen
        </Button>
        {done && (
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => mutation.mutate({ slug, action: 'reset' })}>
            Reset
          </Button>
        )}
      </div>
      {!done && missing.length > 0 && (
        <p className="text-xs text-warning">
          Locked until you finish:{' '}
          {missing.map((m, i) => (
            <span key={m.slug}>
              {i > 0 && ', '}
              <Link to={`/rabbit-hole/${m.slug}`} className="underline underline-offset-2">{m.title}</Link>
            </span>
          ))}
        </p>
      )}
      {error && <p role="alert" className="text-xs text-warning">{error}</p>}
    </div>
  );
}