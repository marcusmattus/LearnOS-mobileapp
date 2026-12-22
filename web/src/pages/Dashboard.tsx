import { useCallback, useEffect, useState } from 'react';
import { DIMENSION_LABEL, STRATEGIES, STRATEGY_LABEL, pct, type KnowledgeMap, type LearningEvent, type LearningSession } from '../../shared/types';
import { api, type ProfileView } from '../lib/api';
import { navigate, useApp } from '../lib/store';
import { Pathway, ProfileBars } from '../components/KnowledgeGraph';
import { Bar, Button, Card, Chip, ErrorNote, Icon, PageHeader, Ring, Spinner, toneFor } from '../components/ui';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const EVENT_LABEL: Record<string, string> = {
  start: 'Opened the session', understood: 'Said "I understand"', confused: 'Said "I\'m confused"', another_way: 'Asked to be taught another way', practice: 'Asked to practise',
  answer: 'Answered a check', teach_back: 'Taught it back', request_teach_back: 'Asked to teach it back', simpler: 'Asked for a simpler version', visual: 'Asked for a visual',
  example: 'Asked for an example', test_me: 'Asked to be tested', next_concept: 'Moved to the next concept', select_concept: 'Chose a concept', session_complete: 'Completed the pathway',
};

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => { setError(null); fn().then(setData).catch((e) => setError(e.message)); }, deps);
  useEffect(load, [load]);
  return { data, error, load, setData };
}
const Loading = ({ what }: { what: string }) => <div className="flex items-center gap-3 text-muted" role="status"><Spinner />Loading {what}…</div>;

// ---- Home -------------------------------------------------------------------------------

export function Home() {
  const { state } = useApp();
  const session = state?.sessions[0];
  const { data: map } = useLoad<KnowledgeMap | null>(() => (session ? api.knowledgeMap(session.id) : Promise.resolve(null)), [session?.id]);
  const { data: profile } = useLoad(() => api.profile(), []);
  const { data: progress } = useLoad(() => api.progress(), []);
  if (!state?.user) return null;
  const current = map?.concepts.find((c) => c.id === map.session.currentConcept);
  const currentState = map?.states.find((s) => s.conceptId === current?.id);
  const recent = (progress?.events ?? []).filter((e) => e.eventType !== 'result' && e.eventType !== 'start').slice(-5).reverse();

  return (
    <div className="rise">
      <header className="mb-8">
        <h1 className="text-4xl sm:text-5xl font-semibold">{greeting()}{state.user.name && !state.user.isDemo ? `, ${state.user.name}` : ''}.</h1>
      </header>

      {session ? (
        <Card className="mb-5 !p-7">
          <div className="eyebrow mb-4">Continue learning</div>
          <div className="flex flex-wrap items-center gap-7">
            <Ring value={session.mastery} size={128} stroke={10} label="mastery" />
            <div className="flex-1 min-w-60">
              <h2 className="text-3xl font-semibold">{session.topic}</h2>
              <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2 text-sm">
                <div><dt className="text-muted">Current focus</dt><dd className="text-base font-medium">{current?.title ?? '…'}</dd></div>
                <div><dt className="text-muted">Recommended</dt><dd className="text-base font-medium">{currentState?.recommendedAction ?? '…'}</dd></div>
              </dl>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="primary" size="lg" iconRight="arrow" onClick={() => navigate(`/learn/${session.id}`)}>{session.completedAt ? 'Review' : 'Continue'}</Button>
                <Button size="lg" onClick={() => navigate('/material')}>Learn something new</Button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="mb-5 !p-8 text-center">
          <h2 className="text-2xl font-semibold">Your profile is ready. Add something to learn.</h2>
          <p className="mt-2 text-muted">A topic, your notes, a PDF or a photo of a diagram.</p>
          <Button className="mt-6" variant="primary" size="lg" iconRight="arrow" onClick={() => navigate('/material')}>Add learning material</Button>
        </Card>
      )}

      <div className="eyebrow mb-3 mt-10">My progress</div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between"><h3 className="font-semibold">Knowledge map</h3>{session && <button className="text-sm text-violet-text underline" onClick={() => navigate(`/knowledge/${session.id}`)}>Open</button>}</div>
          <div className="mt-4 space-y-3">
            {map ? map.concepts.slice(0, 6).map((c) => { const m = map.states.find((s) => s.conceptId === c.id)?.mastery ?? 0; return <Bar key={c.id} label={c.title} value={m} tone={toneFor(m)} />; })
              : <p className="text-sm text-muted">{session ? 'Loading…' : 'Your concepts will appear here once you add material.'}</p>}
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between"><h3 className="font-semibold">Learning patterns</h3><button className="text-sm text-violet-text underline" onClick={() => navigate('/profile')}>Profile</button></div>
          <div className="mt-4">{profile ? <ProfileBars profile={profile.profile} limit={4} /> : <p className="text-sm text-muted">Loading…</p>}</div>
          {profile && <div className="mt-5"><div className="eyebrow mb-2">Current best pathway</div><Pathway steps={profile.pathway} small /></div>}
        </Card>
        <Card>
          <h3 className="font-semibold">Recent learning</h3>
          {recent.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing yet. Your first lesson will show up here.</p> : (
            <ul className="mt-3 space-y-2.5 list-none p-0 m-0 text-sm">
              {recent.map((e) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3">
                  <span>{EVENT_LABEL[e.eventType] ?? e.eventType}{e.strategy && <span className="text-muted"> · {STRATEGY_LABEL[e.strategy]}</span>}</span>
                  <time className="num text-xs text-muted shrink-0">{new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h3 className="font-semibold">Skills</h3>
          {state.sessions.length === 0 ? <p className="mt-3 text-sm text-muted">Each topic you learn becomes a skill here.</p> : (
            <ul className="mt-3 space-y-3 list-none p-0 m-0">
              {state.sessions.slice(0, 4).map((s) => (
                <li key={s.id}><button className="flex w-full items-center gap-3 text-left" onClick={() => navigate(`/knowledge/${s.id}`)}>
                  <Ring value={s.mastery} size={40} stroke={4} /><span className="flex-1 min-w-0"><span className="block truncate font-medium">{s.topic}</span><span className="text-xs text-muted">{s.conceptIds.length} concepts</span></span><Icon name="arrow" size={15} className="text-muted" />
                </button></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

// ---- Profile ----------------------------------------------------------------------------------

export function Profile() {
  const { signOut, state } = useApp();
  const { data, error, load, setData } = useLoad<ProfileView>(() => api.profile(), []);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (error) return <ErrorNote message={error} onRetry={load} />;
  if (!data) return <Loading what="your profile" />;
  const { profile, pathway } = data;
  const session = state?.sessions[0];
  const stats = STRATEGIES.filter((s) => profile.strategyStats[s]?.tries).sort((a, b) => profile.strategyStats[b]!.effectiveness - profile.strategyStats[a]!.effectiveness);
  const LEVELS = ['', 'Very plain', 'Plain', 'Standard', 'Technical', 'Expert'];

  return (
    <div className="rise">
      <PageHeader eyebrow="LearnOS · My learning profile" title="Learning preferences and response patterns">
        How you are currently responding to different ways of being taught. These are adaptive estimates from your interactions, not a diagnosis and not a fixed learning style.
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">Response patterns</h2>
              <span className="text-xs text-muted num">{profile.observations} observation{profile.observations === 1 ? '' : 's'} · updated {new Date(profile.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </div>
            <div className="mt-5"><ProfileBars profile={profile} /></div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">Current best pathway</h2>
            <p className="mt-1 text-sm text-muted">The order LearnOS would try things in today{session ? ` for ${session.topic}` : ''}.</p>
            <div className="mt-4"><Pathway steps={pathway} /></div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">What has worked so far</h2>
            {stats.length === 0 ? <p className="mt-2 text-sm text-muted">No teaching strategies have been tried yet. This fills in as you learn.</p> : (
              <table className="mt-4 w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Strategy</th><th className="pb-2 font-medium">Dimension it informs</th><th className="pb-2 font-medium text-right">Tried</th><th className="pb-2 font-medium text-right">Effectiveness</th></tr></thead>
                <tbody>
                  {stats.map((s) => (
                    <tr key={s} className="border-t border-line">
                      <td className="py-2.5 font-medium">{STRATEGY_LABEL[s]}</td>
                      <td className="py-2.5 text-muted">{DIMENSION_LABEL[STRATEGY_DIM[s]]}</td>
                      <td className="py-2.5 text-right num">{profile.strategyStats[s]!.tries}</td>
                      <td className="py-2.5 text-right num font-semibold">{pct(profile.strategyStats[s]!.effectiveness)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="text-lg font-semibold">Language level</h2>
            <p className="mt-1 text-sm text-muted">How technical lessons should sound. "Make this simpler" lowers it.</p>
            <input type="range" min={1} max={5} value={Math.round(profile.preferredComplexity)} aria-label="Preferred complexity" className="mt-4 w-full accent-[var(--violet)]"
              onChange={(e) => { const v = +e.target.value; setData({ ...data, profile: { ...profile, preferredComplexity: v } }); api.updateProfile({ preferredComplexity: v }).catch(() => load()); }} />
            <div className="mt-1 text-sm font-medium">{LEVELS[Math.round(profile.preferredComplexity)]}</div>
            <div className="mt-5"><Bar label="Current confidence" value={profile.confidence} tone="muted" /></div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">Your data</h2>
            <div className="mt-3 space-y-3 text-sm">
              <div className="rounded-xl bg-green-soft p-3"><div className="flex items-center gap-2 font-semibold text-green"><Icon name="lock" size={15} />Local data</div><p className="mt-1">This profile, your mastery estimates and your learning history are stored on the machine running LearnOS. Learner-state analysis runs there too.</p></div>
              <div className="rounded-xl bg-violet-soft p-3"><div className="flex items-center gap-2 font-semibold text-violet-text"><Icon name="cloud" size={15} />Cloud AI</div><p className="mt-1">Gemini receives the material you add, the answers you ask it to evaluate, and your response estimates as percentages. It never receives your name.</p></div>
            </div>
            <div className="mt-5 border-t border-line pt-4">
              {confirm ? (
                <div role="alertdialog" aria-label="Confirm deletion">
                  <p className="text-sm">This permanently deletes your profile, sessions, mastery estimates and history. It cannot be undone.</p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="danger" icon="trash" disabled={deleting} onClick={() => { setDeleting(true); void signOut().then(() => navigate('/')); }}>{deleting ? 'Deleting…' : 'Delete everything'}</Button>
                    <Button variant="ghost" onClick={() => setConfirm(false)}>Keep my profile</Button>
                  </div>
                </div>
              ) : <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>Delete my learning profile</Button>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

const STRATEGY_DIM = {
  SIMPLE_EXPLANATION: 'written', VISUAL_EXPLANATION: 'visual', REAL_WORLD_ANALOGY: 'example', STEP_BY_STEP: 'written', INTERACTIVE_EXAMPLE: 'practical', QUESTIONING: 'conversation',
  PRACTICE: 'practical', QUIZ: 'retrieval', TEACH_BACK: 'teachBack', CHALLENGE: 'abstraction', COMPARISON: 'abstraction', RECAP: 'retrieval',
} as const;

// ---- Progress ------------------------------------------------------------------------------------

export function Progress() {
  const { data, error, load } = useLoad(() => api.progress(), []);
  const [maps, setMaps] = useState<Record<string, KnowledgeMap>>({});
  useEffect(() => { data?.sessions.slice(0, 3).forEach((s) => api.knowledgeMap(s.id).then((m) => setMaps((x) => ({ ...x, [s.id]: m }))).catch(() => {})); }, [data]);
  if (error) return <ErrorNote message={error} onRetry={load} />;
  if (!data) return <Loading what="your progress" />;
  const events: LearningEvent[] = data.events;
  const results = events.filter((e) => e.eventType === 'result');
  const avg = results.length ? results.reduce((n, e) => n + Number(e.result ?? 0), 0) / results.length / 100 : 0;
  const switches = events.filter((e) => e.eventType === 'another_way' || e.eventType === 'confused').length;
  const Stat = ({ n, label }: { n: string; label: string }) => <Card className="!p-5"><div className="num text-3xl font-semibold">{n}</div><div className="mt-1 text-sm text-muted">{label}</div></Card>;

  return (
    <div className="rise">
      <PageHeader eyebrow="Progress" title="What you have learned, and how" />
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Stat n={String(data.sessions.length)} label={data.sessions.length === 1 ? 'Topic' : 'Topics'} />
        <Stat n={String(results.length)} label="Answers evaluated" />
        <Stat n={results.length ? `${pct(avg)}%` : '–'} label="Average understanding shown" />
        <Stat n={String(switches)} label="Times the approach changed at your request" />
      </div>
      {data.sessions.length === 0 && <Card className="mt-4 text-center"><p className="text-muted">No sessions yet.</p><Button className="mt-4" variant="primary" onClick={() => navigate('/material')}>Add learning material</Button></Card>}
      <div className="mt-4 space-y-4">
        {data.sessions.map((s: LearningSession) => (
          <Card key={s.id}>
            <div className="flex flex-wrap items-center gap-4">
              <Ring value={s.mastery} size={64} stroke={6} />
              <div className="flex-1 min-w-48">
                <h2 className="text-xl font-semibold">{s.topic}</h2>
                <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted">
                  <span>Started {new Date(s.startedAt).toLocaleDateString([], { dateStyle: 'medium' })}</span>
                  {s.completedAt && <Chip tone="green">Completed</Chip>}{s.isDemo && <Chip tone="amber">Demo · includes seeded progress</Chip>}
                </div>
              </div>
              <Button onClick={() => navigate(`/learn/${s.id}`)} iconRight="arrow">{s.completedAt ? 'Review' : 'Continue'}</Button>
            </div>
            {maps[s.id] && (
              <div className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {maps[s.id].concepts.map((c) => { const m = maps[s.id].states.find((x) => x.conceptId === c.id)?.mastery ?? 0; return <Bar key={c.id} label={c.title} value={m} tone={toneFor(m)} />; })}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
