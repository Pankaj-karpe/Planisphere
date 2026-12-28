import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { EmptyState } from '@/design-system/patterns/EmptyState';

interface Props {
  children: ReactNode;
}
interface State {
  failed: boolean;
}

/** Catches crashes in the UI so visitors see a friendly message, never a stack trace. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Details go to the developer console in dev only, never on screen.
    if (import.meta.env.DEV) console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <EmptyState
          title="Something went wrong"
          description="Reloading usually fixes it."
          action={<Button onClick={() => window.location.reload()}>Reload</Button>}
        />
      </div>
    );
  }
}