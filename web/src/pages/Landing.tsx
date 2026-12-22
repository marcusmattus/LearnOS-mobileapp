import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { navigate, useApp } from '../lib/store';
import { LiveActivity, StatusPills } from '../components/Shell';
import { Button, Card, Chip, ErrorNote, Icon, Wordmark } from '../components/ui';

const LOOP = ['Learn', 'Measure', 'Adapt', 'Practice', 'Teach back', 'Measure again', 'Adapt'];

const LEARNERS = [
  { name: 'Learner A', path: ['Technical explanation', 'Worked example', 'Challenge'] },
  { name: 'Learner B', path: ['Visual explanation', 'Analogy', 'Interactive example'] },
  { name: 'Learner C', path: ['Conversation', 'Guided questions', 'Teach back'] },
];

export function Landing() {
  const { state } = useApp();
  return (
    <div className="rise">
      <section className="py-8 sm:py-16 max-w-3xl">
        <div className="mb-8"><Wordmark size={56} tagline /></div>
        <div className="eyebrow mb-4">The adaptive learning operating system</div>
        <h1 className="text-5xl sm:text-7xl font-semibold">How do you want to <span className="brand-text">learn?</span></h1>
        <p className="mt-6 text-xl text-muted max-w-2xl">
          LearnOS watches how you respond to different ways of being taught, builds a living profile of what is working, and changes the teaching method as you go.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" icon="play" onClick={() => navigate('/demo')}>Start demo</Button>
          {state?.user && !state.user.isDemo
            ? <Button size="lg" iconRight="arrow" onClick={() => navigate('/home')}>Continue learning</Button>
            : <Button size="lg" iconRight="arrow" onClick={() => navigate('/onboarding')}>Create my learning profile</Button>}
        </div>
        <p className="mt-4 text-sm text-muted">The demo takes about three minutes and works without an account.</p>
      </section>

      <section aria-label="Brand pillars" className="mb-10 grid gap-3 sm:grid-cols-3">
        {[
          { t: 'Understand', d: 'We analyse how you learn.', c: 'var(--violet)', i: 'brain' as const },
          { t: 'Adapt', d: 'We adapt every lesson to you.', c: 'var(--blue)', i: 'settings' as const },
          { t: 'Grow', d: 'We help you build real understanding.', c: 'var(--green)', i: 'leaf' as const },
        ].map((p) => (
          <div key={p.t} className="card flex items-center gap-4 !rounded-2xl p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-white" style={{ background: p.c, boxShadow: `0 0 24px -4px ${p.c}` }} aria-hidden><Icon name={p.i} size={20} /></span>
            <div><div className="font-semibold" style={{ color: p.c }}>{p.t}</div><div className="text-sm text-muted">{p.d}</div></div>
          </div>
        ))}
      </section>

      <section aria-label="The adaptive loop" className="mb-12">
        <ol className="flex flex-wrap items-center gap-2 list-none p-0 m-0">
          {LOOP.map((s, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium">{s}</span>
              {i < LOOP.length - 1 ? <Icon name="arrow" size={15} className="text-violet-text" /> : <span className="text-violet-text text-lg" aria-label="and repeat">↺</span>}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="eyebrow mb-2">The same content, a different lesson</div>
          <h2 className="text-2xl font-semibold">One PDF. Three learners. Three pathways.</h2>
          <div className="mt-5 space-y-3">
            {LEARNERS.map((l) => (
              <div key={l.name} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-3">
                <span className="w-24 text-sm font-semibold">{l.name}</span>
                {l.path.map((p, i) => (
                  <span key={p} className="flex items-center gap-2"><Chip tone="violet">{p}</Chip>{i < l.path.length - 1 && <Icon name="arrow" size={13} className="text-muted" />}</span>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-5 text-sm text-muted">LearnOS never asks "what learning style are you?". It asks what way of learning is working for you right now, and it keeps asking.</p>
        </Card>
        <Card className="lg:col-span-2">
          <div className="eyebrow mb-2">Hybrid intelligence</div>
          <div className="space-y-4">
            <div className="rounded-xl bg-violet-soft p-4">
              <div className="flex items-center gap-2 font-semibold text-violet-text"><Icon name="cloud" />Gemini · Cloud intelligence</div>
              <p className="mt-1 text-sm">Reads your documents and images, builds the knowledge graph, writes each lesson, and evaluates what you explain back.</p>
            </div>
            <div className="rounded-xl bg-green-soft p-4">
              <div className="flex items-center gap-2 font-semibold text-green"><Icon name="chip" />Gemma · Local intelligence</div>
              <p className="mt-1 text-sm">Reads your learning signals on this device, keeps your profile private, and keeps teaching when the cloud is unreachable.</p>
            </div>
            {state && <StatusPills status={state.status} />}
            <button className="text-sm text-violet-text underline" onClick={() => navigate('/architecture')}>See the architecture</button>
          </div>
        </Card>
      </div>
    </div>
  );
}

const DEMO_STEPS = ['Reading "Understanding Blockchain"', 'Extracting concepts and relationships', 'Building the knowledge graph', 'Loading the demo learning profile'];

export function DemoStart() {
  const { signIn } = useApp();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const run = () => {
    setError(null);
    api.startDemo().then(async ({ user, session }) => { await signIn(user.id); navigate(`/knowledge/${session.id}`); }).catch((e) => setError(e.message));
  };
  useEffect(() => { if (!started.current) { started.current = true; run(); } }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="max-w-xl mx-auto">
      {error ? <ErrorNote message={error} onRetry={run} /> : <LiveActivity title="Preparing the demo…" fallback={DEMO_STEPS} />}
    </div>
  );
}

export function ExitDemo() {
  const { signOut } = useApp();
  const done = useRef(false);
  useEffect(() => { if (!done.current) { done.current = true; void signOut().finally(() => navigate('/')); } }, [signOut]);
  return <p className="text-muted" role="status">Clearing demo data…</p>;
}
