import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Zyra Luxe] Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="container py-5" style={{ minHeight: '60vh' }}>
        <div className="text-center" style={{ maxWidth: 640, margin: '0 auto' }}>
          <i className="bi bi-exclamation-triangle" style={{ fontSize: '4rem', color: '#4d7fff' }} aria-hidden="true" />
          <h1 className="mt-3">Something went wrong</h1>
          <p className="text-secondary mb-4">
            The storefront hit an unexpected error. Your cart is saved locally and will still be available after a reload.
          </p>
          <div className="d-flex justify-content-center gap-3 flex-wrap">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload storefront
            </button>
            <a className="btn btn-outline-light" href="/">
              Back to home
            </a>
          </div>
        </div>
      </main>
    );
  }
}
