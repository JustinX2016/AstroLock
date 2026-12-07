import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AstroLock UI error boundary:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#09090C] p-6 text-[#FAFAFA]">
          <div className="max-w-md rounded-[16px] border border-white/[0.1] bg-[#111116] p-6">
            <h1 className="text-[16px] font-semibold">Something went wrong</h1>
            <p className="mt-2 text-[13px] text-[#A1A1AA]">
              {this.state.error.message || 'An unexpected rendering error occurred.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-[8px] bg-[#FAFAFA] px-3.5 py-2 text-[12px] font-semibold text-[#09090C]"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
