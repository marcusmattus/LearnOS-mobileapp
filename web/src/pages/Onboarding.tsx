import { useState, type ReactNode } from 'react';
import type { Block, Dimension } from '../../shared/types';
import { api, type ProfileView } from '../lib/api';
import { navigate, useApp } from '../lib/store';
import { Blocks } from '../components/Lesson';
import { Pathway, ProfileBars } from '../components/KnowledgeGraph';
import { Button, Card, ErrorNote, Logo, cx } from '../components/ui';

const GOALS = ['Understand something', 'Pass an exam', 'Build a skill', 'Prepare for work', 'Teach someone else', 'Explore a new subject', 'Complete a project'];
const KNOWLEDGE = [
  { label: 'Completely new to it', value: 0 },
  { label: 'I have heard the terms', value: 1 },
  { label: 'I know the basics', value: 2 },
  { label: 'I am fairly confident', value: 3 },
];

// Experiment 1: one idea (why we have seasons), taught four ways. Which lands fastest is the signal.
const FORMATS: { dim: Dimension; label: string; blocks: Block[] }[] = [
  { dim: 'visual', label: 'A', blocks: [{ type: 'diagram', nodes: [{ label: 'Tilted Earth', detail: 'Axis leans 23°' }, { label: 'Orbit', detail: 'Lean stays fixed all year' }, { label: 'Direct light', detail: 'Your half tilts to the Sun' }, { label: 'Summer', detail: 'Longer, stronger days' }] }] },
  { dim: 'example', label: 'B', blocks: [{ type: 'analogy', title: 'A torch on a tilted ball', text: 'Shine a torch straight at a ball and you get a small bright spot. Tilt the ball away and the same light smears into a wide, dim patch. Summer is the bright spot; winter is the smear.' }] },
  { dim: 'written', label: 'C', blocks: [{ type: 'paragraph', text: 'Seasons come from the tilt of the Earth\'s axis, not its distance from the Sun. The hemisphere tilted towards the Sun receives more direct light for more hours, so it warms up.' }] },
  { dim: 'practical', label: 'D', blocks: [{ type: 'steps', items: ['Hold a pen upright, then lean it slightly.', 'Walk it in a circle around a lamp, keeping the lean pointing the same way.', 'Notice which end faces the lamp on each side of the circle.'] }] },
];

const FIRST_MOVE: { dim: Dimension; label: string }[] = [
  { dim: 'practical', label: 'Try it and see what happens' },
  { dim: 'conversation', label: 'Talk it through with someone' },
  { dim: 'written', label: 'Read about it first' },
  { dim: 'visual', label: 'Watch or look at a diagram' },
  { dim: 'retrieval', label: 'Test myself on it' },
  { dim: 'teachBack', label: 'Explain it to someone else' },
];

const ABSTRACT = 'A function maps each element of one set to exactly one element of another.';
const STEPS = 8;

function Choice({ selected, onClick, children, rank }: { selected: boolean; onClick: () => void; children: ReactNode; rank?: number }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={cx('relative w-full rounded-2xl border p-4 text-left transition', selected ? 'border-violet-text bg-violet-soft' : 'border-line bg-surface hover:border-muted')}>
      {rank !== undefined && <span className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-violet text-white text-xs font-semibold">{rank}</span>}
      {children}
    </button>
  );
}

export function Onboarding() {
  const { signIn } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [knowledge, setKnowledge] = useState<number | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [explain, setExplain] = useState<number | null>(null); // 0 yes, 1 partly, 2 no
  const [followUp, setFollowUp] = useState<number | null>(null);
  const [picks, setPicks] = useState<Dimension[]>([]);
  const [moves, setMoves] = useState<Dimension[]>([]);
  const [abstraction, setAbstraction] = useState(3);
  const [complexity, setComplexity] = useState(3);
  const [confidence, setConfidence] = useState(50);
  const [result, setResult] = useState<ProfileView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (list: Dimension[], d: Dimension, max: number) => (list.includes(d) ? list.filter((x) => x !== d) : list.length < max ? [...list, d] : list);

  async function createProfile() {
    setBusy(true); setError(null);
    // Starting estimates only. Each signal nudges a neutral 50%; real interaction data takes over from the first lesson.
    const r: Partial<Record<Dimension, number>> = {};
    const bump = (d: Dimension, by: number) => { r[d] = Math.min(0.95, (r[d] ?? 0.5) + by); };
    picks.forEach((d, i) => bump(d, i === 0 ? 0.28 : 0.14));
    moves.forEach((d, i) => bump(d, i === 0 ? 0.18 : 0.1));
    r.abstraction = 0.2 + abstraction * 0.14;
    if (explain === 0) bump('teachBack', 0.12);
    const selfRated = knowledge ?? 0;
    try {
      const view = await api.onboard({
        name, goals, responses: r,
        preferredComplexity: Math.max(1, Math.min(5, Math.round((complexity + 1 + selfRated * 0.7 + (followUp === 0 ? 0.5 : 0)) / 1.6))),
        confidence: confidence / 100,
      });
      await signIn(view.user.id);
      setResult(view); setStep(6);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const canNext = [true, true, knowledge !== null, goals.length > 0, explain !== null && followUp !== null, picks.length > 0 && moves.length > 0][step] ?? true;
  const next = () => (step === 5 ? void createProfile() : setStep(step + 1));

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-8 flex items-center gap-3" aria-label={`Step ${step + 1} of ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => <span key={i} className={cx('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-violet' : 'bg-surface-2')} />)}
        <span className="num text-xs text-muted">{step + 1}/{STEPS}</span>
      </div>

      <div key={step} className="rise">
        {step === 0 && (
          <div className="text-center py-6">
            <div className="inline-block"><Logo size={64} /></div>
            <h1 className="mt-6 text-4xl font-semibold">Welcome to LearnOS</h1>
            <p className="mt-4 text-lg text-muted">In about two minutes we will build a first picture of how you respond to different ways of learning. It is a starting estimate, and it will keep changing as you learn.</p>
            <label className="mt-8 block text-left text-sm">
              <span className="text-muted">What should we call you? (optional)</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="given-name" className="mt-1.5 w-full rounded-xl border border-line bg-surface p-3 outline-none focus:border-violet-text" />
            </label>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 className="text-3xl font-semibold">What do you want to learn?</h1>
            <p className="mt-2 text-muted">A topic is enough. You can add a document, notes or a link on the next screen after your profile.</p>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} placeholder="For example: blockchain" aria-label="Topic"
              className="mt-6 w-full rounded-2xl border border-line bg-surface p-4 text-lg outline-none focus:border-violet-text" />
            <div className="mt-3 flex flex-wrap gap-2">
              {['Blockchain', 'Photosynthesis', 'Compound interest', 'How neural networks learn'].map((t) => (
                <button key={t} onClick={() => setTopic(t)} className="rounded-full border border-line px-3 py-1.5 text-sm text-muted hover:text-text hover:border-muted">{t}</button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className="text-3xl font-semibold">How much do you know{topic ? ` about ${topic.toLowerCase()}` : ''} already?</h1>
            <div className="mt-6 space-y-3">{KNOWLEDGE.map((k) => <Choice key={k.value} selected={knowledge === k.value} onClick={() => setKnowledge(k.value)}>{k.label}</Choice>)}</div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h1 className="text-3xl font-semibold">What is this for?</h1>
            <p className="mt-2 text-muted">Choose any that apply.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {GOALS.map((g) => <Choice key={g} selected={goals.includes(g)} onClick={() => setGoals(goals.includes(g) ? goals.filter((x) => x !== g) : [...goals, g])}>{g}</Choice>)}
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <h1 className="text-3xl font-semibold">A quick check of where you are</h1>
            <p className="mt-2 text-muted">Two questions. The second depends on your first answer.</p>
            <fieldset className="mt-6">
              <legend className="font-medium">Could you explain the basics{topic ? ` of ${topic.toLowerCase()}` : ''} to a friend right now?</legend>
              <div className="mt-3 grid grid-cols-3 gap-3">{['Yes', 'Partly', 'Not yet'].map((l, i) => <Choice key={l} selected={explain === i} onClick={() => { setExplain(i); setFollowUp(null); }}>{l}</Choice>)}</div>
            </fieldset>
            {explain !== null && (
              <fieldset className="mt-6 rise">
                <legend className="font-medium">{explain === 0 ? 'Could you handle a tricky follow-up question about it?' : explain === 1 ? 'Is it the vocabulary or the underlying idea that feels shaky?' : 'When something is brand new, what helps you most at the very start?'}</legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {(explain === 0 ? ['Probably', 'Maybe', 'Unlikely'] : explain === 1 ? ['The vocabulary', 'The idea', 'Both'] : ['The big picture first', 'One small example', 'Clear definitions']).map((l, i) =>
                    <Choice key={l} selected={followUp === i} onClick={() => setFollowUp(i)}>{l}</Choice>)}
                </div>
              </fieldset>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-10">
            <div>
              <div className="eyebrow mb-2">Experiment 1 of 3</div>
              <h1 className="text-3xl font-semibold">Why do we have seasons?</h1>
              <p className="mt-2 text-muted">The same idea, four ways. Pick the one that clicks fastest, then a second choice if there is one.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {FORMATS.map((f) => (
                  <Choice key={f.dim} selected={picks.includes(f.dim)} rank={picks.includes(f.dim) ? picks.indexOf(f.dim) + 1 : undefined} onClick={() => setPicks(toggle(picks, f.dim, 2))}>
                    <Blocks blocks={f.blocks} compact />
                  </Choice>
                ))}
              </div>
            </div>
            <div>
              <div className="eyebrow mb-2">Experiment 2 of 3</div>
              <h2 className="text-2xl font-semibold">When you meet something new, what do you reach for?</h2>
              <p className="mt-2 text-muted">Pick up to two, first choice first.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {FIRST_MOVE.map((f) => <Choice key={f.dim + f.label} selected={moves.includes(f.dim)} rank={moves.includes(f.dim) ? moves.indexOf(f.dim) + 1 : undefined} onClick={() => setMoves(toggle(moves, f.dim, 2))}>{f.label}</Choice>)}
              </div>
            </div>
            <div>
              <div className="eyebrow mb-2">Experiment 3 of 3</div>
              <h2 className="text-2xl font-semibold">How does this sentence sit with you?</h2>
              <blockquote className="mt-3 rounded-2xl border border-line bg-surface p-4 text-lg">{ABSTRACT}</blockquote>
              <label className="mt-4 block text-sm">
                <span className="flex justify-between text-muted"><span>I would need an example first</span><span>Clear as it stands</span></span>
                <input type="range" min={1} max={5} value={abstraction} onChange={(e) => setAbstraction(+e.target.value)} className="mt-2 w-full accent-[var(--violet)]" aria-label="Comfort with abstract statements" />
              </label>
              <label className="mt-5 block text-sm">
                <span className="flex justify-between text-muted"><span>Keep the language plain</span><span>Use the technical terms</span></span>
                <input type="range" min={1} max={5} value={complexity} onChange={(e) => setComplexity(+e.target.value)} className="mt-2 w-full accent-[var(--violet)]" aria-label="Preferred language level" />
              </label>
              <label className="mt-5 block text-sm">
                <span className="flex justify-between text-muted"><span>How confident do you feel about learning this?</span><span className="num">{confidence}%</span></span>
                <input type="range" min={0} max={100} step={5} value={confidence} onChange={(e) => setConfidence(+e.target.value)} className="mt-2 w-full accent-[var(--violet)]" aria-label="Confidence" />
              </label>
            </div>
          </div>
        )}

        {step === 6 && result && (
          <div>
            <div className="eyebrow mb-2">LearnOS · My learning profile</div>
            <h1 className="text-3xl font-semibold">{result.user.name ? `${result.user.name}, here` : 'Here'} is your starting profile</h1>
            <p className="mt-2 text-muted">Learning preferences and response patterns, estimated from the experiments you just did.</p>
            <Card className="mt-6"><ProfileBars profile={result.profile} /></Card>
            <Card className="mt-4">
              <div className="eyebrow mb-3">Current best pathway</div>
              <Pathway steps={result.pathway} />
            </Card>
            <p className="mt-4 text-sm text-muted">These are adaptive estimates, not a diagnosis and not a fixed "learning style". Every answer, every "I'm confused" and every "teach me another way" will update them.</p>
          </div>
        )}

        {step === 7 && (
          <div className="text-center py-6">
            <h1 className="text-4xl font-semibold">Ready when you are</h1>
            <p className="mt-4 text-lg text-muted">Add what you want to learn from. LearnOS will map it into concepts and start with the approach most likely to work for you.</p>
            <Button className="mt-8" variant="primary" size="lg" iconRight="arrow" onClick={() => navigate(topic ? `/material?topic=${encodeURIComponent(topic)}` : '/material')}>Start learning</Button>
          </div>
        )}
      </div>

      {error && <div className="mt-6"><ErrorNote message={error} onRetry={createProfile} /></div>}

      {step < 7 && (
        <div className="mt-10 flex items-center justify-between">
          {step > 0 && step < 6 ? <Button variant="ghost" icon="back" onClick={() => setStep(step - 1)}>Back</Button> : <span />}
          {step === 6
            ? <Button variant="primary" size="lg" iconRight="arrow" onClick={() => setStep(7)}>Continue</Button>
            : <Button variant="primary" size="lg" iconRight="arrow" disabled={!canNext || busy} onClick={next}>{step === 0 ? 'Create my learning profile' : step === 5 ? (busy ? 'Building your profile…' : 'Generate my profile') : 'Continue'}</Button>}
        </div>
      )}
    </div>
  );
}
