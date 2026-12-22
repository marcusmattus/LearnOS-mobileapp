import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppProvider } from './lib/store';
import './index.css';

/** Last line of defence: a render error shows a way back instead of a blank page. */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-lg p-10">
        <h1 className="text-2xl font-semibold">Something broke on this screen.</h1>
        <p className="mt-3 text-muted">Your progress is saved. Reload to pick up where you were.</p>
        <button className="mt-6 rounded-xl bg-violet px-5 py-3 font-medium text-white" onClick={() => window.location.reload()}>Reload LearnOS</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Boundary><AppProvider><App /></AppProvider></Boundary></StrictMode>,
);
