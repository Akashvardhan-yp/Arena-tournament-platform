import React, { type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('Arena League screen failed', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-background p-6">
          <section className="w-full max-w-sm space-y-3 rounded-2xl border bg-card p-6 text-center">
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-sm text-muted-foreground">This screen could not be loaded. You can reload Arena League and try again.</p>
            <button className="w-full rounded-lg border px-4 py-2 text-sm" onClick={() => window.location.reload()}>Reload app</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
