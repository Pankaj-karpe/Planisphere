import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { Spinner } from '@/design-system/primitives/Spinner';
import { isSignedIn, useAuthStore } from '@/state/authStore';

const AskTheSkyView = lazy(() =>
  import('@/features/ask-the-sky/AskTheSkyView').then((m) => ({ default: m.AskTheSkyView })),
);

/** Floating assistant, available on every page except /ask and /login. */
export function ChatDock() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const signedIn = useAuthStore((s) => isSignedIn(s));

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (pathname === '/ask' || pathname === '/login') return null;

  if (!open) {
    return (
      <Button
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 shadow-glow"
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        Ask the Sky
      </Button>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Ask the Sky"
      className="fixed inset-x-2 bottom-2 z-50 h-[min(38rem,calc(100dvh-5rem))] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[26rem]"
    >
      {signedIn ? (
        <Suspense
          fallback={
            <div className="grid h-full place-items-center rounded-2xl border border-line/70 bg-[#0b0e17]/90">
              <Spinner />
            </div>
          }
        >
          <AskTheSkyView variant="dock" onClose={() => setOpen(false)} />
        </Suspense>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-line/70 bg-[#0b0e17]/90 p-6 text-center text-[#F3F5F8] backdrop-blur-xl">
          <p className="text-sm">Sign in to chat with the sky assistant.</p>
          <Link
            to={`/login?next=${encodeURIComponent(pathname)}`}
            onClick={() => setOpen(false)}
            className="inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-medium text-bg"
          >
            Sign in
          </Link>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Close</Button>
        </div>
      )}
    </div>
  );
}