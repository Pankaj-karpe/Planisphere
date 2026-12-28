import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { ErrorBoundary } from '@/design-system/patterns/ErrorBoundary';
import { queryClient } from '@/services/queryClient';
import { useSettingsStore } from '@/state/settingsStore';

const THEME_COLOR = { space: '#050814', night: '#000000' } as const;

/** Copies the user's settings onto <html> so CSS can react to them. */
function DocumentSettings() {
  const theme = useSettingsStore((s) => s.theme);
  const motion = useSettingsStore((s) => s.motion);
  const quality = useSettingsStore((s) => s.quality);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.motion = motion;
    root.dataset.quality = quality;
    // The phone's browser bar follows the theme too.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  }, [theme, motion, quality]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <DocumentSettings />
        {children}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}