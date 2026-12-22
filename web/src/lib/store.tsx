import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, TraceEvent } from '../../shared/types';
import { api, setUserId } from './api';

// ---- Tiny hash router ----------------------------------------------------------

const read = () => window.location.hash.replace(/^#/, '') || '/';
export function navigate(path: string) { window.location.hash = path; window.scrollTo({ top: 0 }); }
export function useRoute() {
  const [path, setPath] = useState(read);
  useEffect(() => { const on = () => setPath(read()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return path;
}

// ---- Accessibility + display settings (per browser) ------------------------------

export interface Settings { theme: 'dark' | 'light'; textScale: number; contrast: 'normal' | 'high'; motion: 'full' | 'reduced'; debug: boolean }
const DEFAULTS: Settings = { theme: 'dark', textScale: 1, contrast: 'normal', motion: 'full', debug: false };
function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('learnos.settings') ?? '{}') }; } catch { return DEFAULTS; }
}

// ---- App context ------------------------------------------------------------------

interface Ctx {
  state: AppState | null;
  loadError: string | null;
  refresh: () => Promise<AppState | null>;
  signIn: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  trace: TraceEvent[];
  /** Status lines emitted since `markActivity()` was last called: the live activity feed. */
  activity: TraceEvent[];
  markActivity: () => void;
  clearTrace: () => void;
}
const AppContext = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(AppContext); if (!c) throw new Error('AppProvider missing'); return c; };

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const [mark, setMark] = useState(0);
  const count = useRef(0);

  const refresh = useCallback(async () => {
    try { const s = await api.state(); setState(s); setLoadError(null); if (!s.user) setUserId(null); return s; }
    catch (e) { setLoadError((e as Error).message); return null; }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  // Live trace: every model call and agent decision, streamed from the server.
  useEffect(() => {
    api.trace().then((t) => { setTrace(t); count.current = t.length; setMark(t.length); }).catch(() => {});
    const es = new EventSource('/api/events');
    es.onmessage = (m) => {
      try { const e = JSON.parse(m.data) as TraceEvent; count.current += 1; setTrace((t) => [...t.slice(-299), e]); } catch { /* ignore a malformed frame */ }
    };
    return () => es.close();
  }, []);

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = settings.theme; r.dataset.contrast = settings.contrast; r.dataset.motion = settings.motion;
    r.style.setProperty('--text-scale', String(settings.textScale));
    try { localStorage.setItem('learnos.settings', JSON.stringify(settings)); } catch { /* private mode */ }
  }, [settings]);

  const value = useMemo<Ctx>(() => ({
    state, loadError, refresh, settings, trace,
    activity: trace.slice(Math.max(0, trace.length - (count.current - mark))),
    markActivity: () => setMark(count.current),
    clearTrace: () => { setTrace([]); count.current = 0; setMark(0); },
    setSettings: (patch) => setSettingsState((s) => ({ ...s, ...patch })),
    signIn: async (id) => { setUserId(id); await refresh(); },
    signOut: async () => { try { await api.deleteProfile(); } finally { setUserId(null); setTrace([]); count.current = 0; setMark(0); await refresh(); } },
  }), [state, loadError, refresh, settings, trace, mark]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
