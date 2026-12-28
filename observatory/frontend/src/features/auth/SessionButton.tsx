import { Link } from 'react-router-dom';
import { signOut } from '@/features/auth/logout';
import { Button } from '@/design-system/primitives/Button';
import { isSignedIn, useAuthStore } from '@/state/authStore';

export function SessionButton() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  if (signedIn) {
    return (
      <Button variant="ghost" size="sm" onClick={signOut}>
        Sign out
      </Button>
    );
  }
  return (
    <Link
      to="/login"
      className="inline-flex h-9 items-center rounded-xl px-3 text-sm text-muted hover:text-ink"
    >
      Sign in
    </Link>
  );
}