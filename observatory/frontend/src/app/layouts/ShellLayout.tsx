import { NavLink, Outlet } from 'react-router-dom';
import { ApiStatus } from '@/app/layouts/ApiStatus';
import { StarfieldCanvas } from '@/engine/particles/StarfieldCanvas';
import { NightVisionToggle } from '@/features/settings/components/NightVisionToggle';
import { cn } from '@/utils/cn';
import { ChatDock } from '@/features/ask-the-sky/ChatDock';
import { SessionButton } from '@/features/auth/SessionButton';
import { useSessionExpiry } from '@/features/auth/useSessionExpiry';

// Stations are added here as they are built.
const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/tonight', label: 'Tonight', end: false },
  { to: '/objects', label: 'Objects', end: false },
  { to: '/settings', label: 'Settings', end: false },
  { to: '/ask', label: 'Ask the Sky', end: false },
  { to: '/solar-system', label: 'Solar System', end: false },
  { to: '/rabbit-hole', label: 'Rabbit Hole', end: false },
  { to: '/scale', label: 'Scale', end: false },
  { to: '/wonder', label: 'Daily Wonder', end: false },
  { to: '/events', label: 'Events', end: false },
  { to: '/notebook', label: 'Notebook', end: false },
] as const;

export function ShellLayout() {
  useSessionExpiry();
  return (
    <div className="flex min-h-dvh flex-col">
      <StarfieldCanvas />
      {/* Keyboard users can jump past the menu. Visible only when focused. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/70 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <NavLink to="/" className="font-semibold tracking-tight">
            Observatory
          </NavLink>
          <nav aria-label="Main" className="flex flex-1 items-center gap-1 overflow-x-auto">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm transition-colors',
                    isActive ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <ApiStatus />
          <SessionButton />
          <NightVisionToggle />
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-line/60 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-xs text-muted">
        Sky positions are computed for your approximate location. Estimates are always labeled.
      </footer>

      <ChatDock />
    </div>
  );
}