import { useEffect, useRef, useState, type ReactNode } from 'react';
import { STRATEGY_LABEL, pct, type SystemStatus, type TraceEvent } from '../../shared/types';
import { navigate, useApp } from '../lib/store';
import { Button, Chip, Icon, Logo, Spinner, Wordmark, cx } from './ui';

const NAV = [
  { label: 'Home', path: '/home' },
  { label: 'Learn', path: '/learn' },
  { label: 'Knowledge', path: '/knowledge' },
  { label: 'Profile', path: '/profile' },
  { label: 'Progress', path: '/progress' },
];

const MODE: Record<SystemStatus['mode'], { label: string; detail: string }> = {
  hybrid: { label: 'Hybrid', detail: 'Gemini in the cloud, Gemma on this device.' },
  'cloud-only': { label: 'Cloud + local rules', detail: 'Gemini in the cloud. Gemma is not connected, so learner-state analysis uses local rules.' },
  'offline-local': { label: 'Offline learning mode', detail: 'Cloud AI is unavailable. Gemma is teaching on this device.' },
  'offline-rules': { label: 'Offline learning mode', detail: 'Cloud AI and Gemma are both unavailable. Lessons come from stored teaching kits and local rules.' },
};

export function StatusPills({ status }: { status: SystemStatus }) {
  const cloud = status.gemini.configured && status.gemini.lastOk !== false;
  return (
    <div className="flex flex-wrap items-center gap-2" title={MODE[status.mode].detail}>
      <Chip tone={cloud ? 'violet' : 'muted'}><Icon name="cloud" size={13} />Gemini · {cloud ? 'cloud' : status.gemini.configured ? 'unreachable' : 'no key'}</Chip>
      <Chip tone={status.gemma.connected ? 'green' : 'muted'}><Icon name="chip" size={13} />Gemma · {status.gemma.connected ? 'local' : 'not connected'}</Chip>
    </div>
  );
}

function SettingsMenu() {
  const { settings, setSettings } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
    <label className="flex items-center justify-between gap-4 py-2 text-sm cursor-pointer">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-[var(--violet)]" />
    </label>
  );
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" aria-label="Display and accessibility settings"
        className="grid h-9 w-9 place-items-center rounded-xl border border-line text-muted hover:text-text"><Icon name="settings" /></button>
      {open && (
        <div role="dialog" aria-label="Display and accessibility" className="absolute right-0 top-11 z-40 w-72 rounded-2xl glass p-4 shadow-2xl rise">
          <div className="eyebrow mb-2">Display & accessibility</div>
          <Toggle label="Light mode" on={settings.theme === 'light'} set={(v) => setSettings({ theme: v ? 'light' : 'dark' })} />
          <Toggle label="High contrast" on={settings.contrast === 'high'} set={(v) => setSettings({ contrast: v ? 'high' : 'normal' })} />
          <Toggle label="Reduce motion" on={settings.motion === 'reduced'} set={(v) => setSettings({ motion: v ? 'reduced' : 'full' })} />
          <div className="py-2 text-sm">
            <div className="mb-2">Text size</div>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Text size">
              {[['A', 0.9], ['A', 1], ['A', 1.15], ['A', 1.3]].map(([l, v], i) => (
                <button key={i} role="radio" aria-checked={settings.textScale === v} aria-label={`Text size ${Math.round((v as number) * 100)}%`} onClick={() => setSettings({ textScale: v as number })}
                  className={cx('rounded-lg border py-1.5', settings.textScale === v ? 'border-violet-text bg-violet-soft' : 'border-line')} style={{ fontSize: `${0.7 + i * 0.15}rem` }}>{l}</button>
              ))}
            </div>
          </div>
          <Toggle label="Show agent trace" on={settings.debug} set={(v) => setSettings({ debug: v })} />
        </div>
      )}
    </div>
  );
}

export function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { state, settings, setSettings } = useApp();
  const latest = state?.sessions[0];
  const resolve = (p: string) => (p === '/learn' ? (latest ? `/learn/${latest.id}` : '/material') : p === '/knowledge' ? (latest ? `/knowledge/${latest.id}` : '/material') : p);
  const active = (p: string) => route === p || route.startsWith(p + '/');
  return (
    <div className="min-h-screen page-glow">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-violet focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <header className="sticky top-0 z-30 glass !border-x-0 !border-t-0">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <button onClick={() => navigate(state?.user ? '/home' : '/')} className="flex items-center gap-2.5" aria-label="LearnOS home">
            <Wordmark size={30} />
          </button>
          {state?.user && (
            <nav aria-label="Main" className="hidden md:flex items-center gap-1 ml-4">
              {NAV.map((n) => (
                <button key={n.path} onClick={() => navigate(resolve(n.path))} aria-current={active(n.path) ? 'page' : undefined}
                  className={cx('rounded-lg px-3 py-1.5 text-sm transition', active(n.path) ? 'bg-surface-2 text-text' : 'text-muted hover:text-text')}>{n.label}</button>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden lg:block">{state && <StatusPills status={state.status} />}</div>
            <button onClick={() => setSettings({ debug: !settings.debug })} aria-pressed={settings.debug} aria-label="Toggle agent trace panel"
              className={cx('grid h-9 w-9 place-items-center rounded-xl border', settings.debug ? 'border-violet-text text-violet-text bg-violet-soft' : 'border-line text-muted hover:text-text')}><Icon name="activity" /></button>
            <SettingsMenu />
          </div>
        </div>
        {state?.user && (
          <nav aria-label="Main" className="md:hidden flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map((n) => (
              <button key={n.path} onClick={() => navigate(resolve(n.path))} aria-current={active(n.path) ? 'page' : undefined}
                className={cx('rounded-lg px-3 py-1.5 text-sm whitespace-nowrap', active(n.path) ? 'bg-surface-2 text-text' : 'text-muted')}>{n.label}</button>
            ))}
          </nav>
        )}
        {state?.user?.isDemo && (
          <div className="border-t border-line bg-amber-soft px-4 py-1.5 text-center text-xs text-amber">
            Demo Mode · sample learner and seeded progress · <button className="underline" onClick={() => navigate('/demo')}>Reset demo</button> · <button className="underline" onClick={() => navigate('/exit-demo')}>Exit demo</button>
          </div>
        )}
        {state && !state.status.gemini.configured && !state.user?.isDemo && (
          <div className="border-t border-line bg-surface-2 px-4 py-1.5 text-center text-xs text-muted">Offline learning mode · no Gemini key is configured, so lessons come from stored teaching kits.</div>
        )}
      </header>
      <div className={cx('mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 transition-[padding]', settings.debug && 'xl:pr-[25rem] xl:max-w-none xl:pl-10')}>
        <main id="main">{children}</main>
        <footer className="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-muted">
          <span>Don't adapt the learner to the lesson. <span className="brand-text font-medium">Adapt the lesson to the learner.</span></span>
          <span className="flex gap-4">
            <button className="hover:text-text" onClick={() => navigate('/architecture')}>Architecture</button>
            <button className="hover:text-text" onClick={() => navigate('/teacher')}>Teacher mode</button>
          </span>
        </footer>
      </div>
      {settings.debug && <DebugPanel />}
    </div>
  );
}

// ---- Live activity: what the agent is doing right now -----------------------------------

export function LiveActivity({ title, fallback }: { title: string; fallback: string[] }) {
  const { activity } = useApp();
  const lines: { text: string; where?: string }[] = [];
  for (const e of activity) {
    if (lines.at(-1)?.text === e.status) continue;
    lines.push({ text: e.status, where: e.route === 'cloud' ? 'Gemini · cloud' : e.route === 'local' ? 'on this device' : undefined });
  }
  const shown = lines.length ? lines.slice(-6) : [{ text: fallback[0] }];
  return (
    <div className="py-10" role="status" aria-live="polite">
      <div className="flex items-center gap-4">
        <div className="relative grid h-14 w-14 place-items-center">
          <span className="absolute inset-0 rounded-full border-2 border-violet pulse-ring" aria-hidden />
          <Logo size={34} />
        </div>
        <div className="text-xl font-semibold">{title}</div>
      </div>
      <ul className="mt-6 space-y-2.5 list-none p-0">
        {shown.map((l, i) => {
          const last = i === shown.length - 1;
          return (
            <li key={i + l.text} className={cx('flex items-center gap-3 rise', last ? 'text-text' : 'text-muted')}>
              {last ? <Spinner size={16} /> : <Icon name="check" size={16} className="text-green" />}
              <span>{l.text}</span>{l.where && <span className="text-xs text-muted">· {l.where}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---- Observability panel -------------------------------------------------------------------

function Row({ e }: { e: TraceEvent }) {
  const tone = e.route === 'cloud' ? 'violet' : e.route === 'local' ? 'green' : 'muted';
  return (
    <li className="border-b border-line px-4 py-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <Chip tone={e.ok ? tone : 'danger'}>{e.route === 'cloud' ? 'CLOUD' : e.route === 'local' ? 'LOCAL' : 'ENGINE'}</Chip>
        <span className="num text-muted">{e.latencyMs !== undefined ? `${e.latencyMs} ms` : ''} · {new Date(e.at).toLocaleTimeString()}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[4.5rem_1fr] gap-x-2 gap-y-1 font-mono">
        <dt className="text-muted">MODEL</dt><dd className="break-words">{e.model}</dd>
        <dt className="text-muted">TASK</dt><dd className="break-words">{e.task === 'status' ? e.status : e.task}</dd>
        {e.strategy && <><dt className="text-muted">STRATEGY</dt><dd>{e.strategy}</dd></>}
        {e.reason && <><dt className="text-muted">REASON</dt><dd className="break-words font-sans">{e.reason}</dd></>}
        {e.masteryFrom !== undefined && e.masteryTo !== undefined && <><dt className="text-muted">MASTERY</dt><dd className="num">{pct(e.masteryFrom)}% → {pct(e.masteryTo)}%</dd></>}
        {e.error && <><dt className="text-danger">ERROR</dt><dd className="break-words text-danger">{e.error}</dd></>}
      </dl>
    </li>
  );
}

function DebugPanel() {
  const { trace, state, setSettings, clearTrace } = useApp();
  const [hideStatus, setHideStatus] = useState(true);
  const rows = (hideStatus ? trace.filter((e) => e.task !== 'status') : trace).slice().reverse();
  const last = [...trace].reverse().find((e) => e.strategy);
  return (
    <aside aria-label="Agent trace" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[60vh] flex-col glass xl:inset-y-0 xl:left-auto xl:right-0 xl:max-h-none xl:w-96 xl:!border-y-0 xl:!border-r-0">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <div className="eyebrow">Agent trace</div>
          <div className="text-xs text-muted">Every model call and decision, live. No keys or raw prompts are shown.</div>
        </div>
        <button aria-label="Close agent trace" onClick={() => setSettings({ debug: false })} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:text-text"><Icon name="x" /></button>
      </div>
      {state && (
        <div className="grid grid-cols-2 gap-2 border-b border-line p-3 text-xs">
          <div className="rounded-xl bg-violet-soft p-2.5"><div className="font-semibold text-violet-text">GEMINI · Cloud intelligence</div><div className="mt-0.5 font-mono break-all">{state.status.gemini.configured ? state.status.gemini.model : 'not configured'}</div></div>
          <div className="rounded-xl bg-green-soft p-2.5"><div className="font-semibold text-green">GEMMA · Local intelligence</div><div className="mt-0.5 font-mono break-all">{state.status.gemma.connected ? `${state.status.gemma.model} (${state.status.gemma.provider})` : 'not connected · rules active'}</div></div>
          {last?.strategy && <div className="col-span-2 rounded-xl bg-surface-2 p-2.5"><span className="text-muted">Current strategy </span><span className="font-semibold">{STRATEGY_LABEL[last.strategy]}</span></div>}
        </div>
      )}
      <div className="flex items-center justify-between px-4 py-2 text-xs text-muted">
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={hideStatus} onChange={(e) => setHideStatus(e.target.checked)} className="accent-[var(--violet)]" />Hide status lines</label>
        <Button size="sm" variant="ghost" onClick={clearTrace}>Clear</Button>
      </div>
      <ul className="flex-1 overflow-y-auto list-none m-0 p-0">
        {rows.length === 0 && <li className="p-6 text-sm text-muted">Nothing yet. Start a lesson and each decision will appear here.</li>}
        {rows.map((e) => <Row key={e.id} e={e} />)}
      </ul>
    </aside>
  );
}
