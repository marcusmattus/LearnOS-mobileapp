import { useCallback, useEffect, useRef, useState } from 'react';
import { STRATEGY_LABEL, pct, type Feedback, type KnowledgeMap, type LearnerEvent, type LearningProfile, type Step } from '../../shared/types';
import { api, type ProfileView } from '../lib/api';
import { useReadAloud } from '../lib/speech';
import { navigate, useApp } from '../lib/store';
import { Pathway, ProfileBars } from '../components/KnowledgeGraph';
import { Blocks, FeedbackView, InteractionView, blocksToText, type Answer } from '../components/Lesson';
import { LiveActivity } from '../components/Shell';
import { Button, Card, Chip, ErrorNote, Icon, Ring, SourceBadge, Wordmark, cx, toneFor } from '../components/ui';

const EXPLAINS = new Set(['SIMPLE_EXPLANATION', 'VISUAL_EXPLANATION', 'REAL_WORLD_ANALOGY', 'STEP_BY_STEP', 'COMPARISON', 'RECAP']);

const DEMO_STEPS = [
  { title: 'Adaptive lesson', hint: 'Read the first explanation, then press "I understand".' },
  { title: 'Get one wrong', hint: 'Pick a wrong answer on purpose, to see LearnOS detect the problem.' },
  { title: 'Teach me another way', hint: 'LearnOS already switched approach. Press "Teach me another way" to make it switch again.' },
  { title: 'Practice', hint: 'Press "I understand" or "Practice" and complete the exercise.' },
  { title: 'Teach it back', hint: 'Press "Let me teach it back", then write, speak or insert the sample answer.' },
  { title: 'Updated mastery', hint: 'Mastery and your profile have updated. Open Profile to see what changed.' },
];

function DemoCoach({ stage }: { stage: number }) {
  return (
    <aside aria-label="Demo guide" className="mb-5 rounded-2xl border border-amber/40 bg-amber-soft p-4">
      <ol className="flex flex-wrap gap-x-4 gap-y-1.5 list-none p-0 m-0 text-xs">
        {DEMO_STEPS.map((s, i) => (
          <li key={s.title} className={cx('flex items-center gap-1.5', i === stage ? 'font-semibold text-text' : i < stage ? 'text-green' : 'text-muted')} aria-current={i === stage ? 'step' : undefined}>
            {i < stage ? <Icon name="check" size={13} /> : <span className="num">{i + 1}</span>}{s.title}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm"><span className="font-semibold text-amber">Demo guide: </span>{DEMO_STEPS[Math.min(stage, DEMO_STEPS.length - 1)].hint}</p>
    </aside>
  );
}

function Closing({ onProfile, onMap }: { onProfile: () => void; onMap: () => void }) {
  return (
    <Card className="mt-6 text-center !py-10 rise">
      <div className="inline-block"><Wordmark size={48} tagline /></div>
      <p className="mt-7 text-2xl font-semibold">Your knowledge is unique.<br />Your learning process should be too.</p>
      <p className="mt-4 text-lg">Don't adapt the learner to the lesson.<br /><span className="brand-text font-semibold">Adapt the lesson to the learner.</span></p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={onProfile}>See my updated profile</Button>
        <Button onClick={onMap}>Open the knowledge map</Button>
      </div>
    </Card>
  );
}

export function Learn({ sessionId }: { sessionId: string }) {
  const { markActivity, refresh, state } = useApp();
  const [step, setStep] = useState<Step | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState<string | null>('Opening your session…');
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null);
  const [map, setMap] = useState<KnowledgeMap | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const baseline = useRef<LearningProfile | null>(null);
  const shownAt = useRef(Date.now());
  const [demo, setDemo] = useState({ wrong: false, switched: false, practised: false, taught: false });
  const [showWhy, setShowWhy] = useState(true);
  const voice = useReadAloud();
  const heading = useRef<HTMLHeadingElement>(null);

  const sync = useCallback(() => {
    Promise.all([api.knowledgeMap(sessionId), api.profile()]).then(([m, p]) => { setMap(m); setProfile(p); baseline.current ??= p.profile; }).catch(() => {});
  }, [sessionId]);

  const run = useCallback((label: string, request: () => Promise<Step>, after?: (s: Step) => void) => {
    setLoading(label); setError(null); markActivity(); voice.stop();
    request().then((s) => {
      setStep(s); setFeedback(s.feedback ?? null); after?.(s); shownAt.current = Date.now(); sync(); void refresh();
    }).catch((e) => setError({ message: e.message, retry: () => run(label, request, after) })).finally(() => setLoading(null));
  }, [markActivity, refresh, sync, voice]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run('Opening your session…', () => api.start(sessionId)); }, [sessionId]);
  useEffect(() => { if (!loading && !feedback) heading.current?.focus(); }, [step?.id, loading, feedback]);

  const send = (event: LearnerEvent, label: string) => {
    if (event.type === 'another_way') setDemo((d) => ({ ...d, switched: true }));
    run(label, () => api.next(sessionId, event));
  };
  const submit = (answer: Answer) => {
    if (!step?.interaction) return;
    const kind = step.interaction.type, ms = Date.now() - shownAt.current;
    run('Testing your understanding…', () => (kind === 'teach_back' ? api.teachBack(sessionId, step.id, String(answer)) : api.evaluate(sessionId, step.id, answer, ms)), (s) => {
      const f = s.feedback; if (!f) return;
      setDemo((d) => ({
        wrong: d.wrong || f.correct === false,
        switched: d.switched,
        practised: d.practised || (d.switched && (f.correct === true || (kind === 'free' && f.understanding >= 0.5))),
        taught: d.taught || kind === 'teach_back',
      }));
    });
  };

  const isDemo = !!state?.user?.isDemo;
  const stage = !demo.wrong ? (step?.interaction ? 1 : 0) : !demo.switched ? 2 : demo.taught ? 5 : !demo.practised ? 3 : 4;
  const conceptState = map?.states.find((s) => s.conceptId === step?.conceptId);
  const mastery = conceptState?.mastery ?? 0;
  const isExplain = step ? EXPLAINS.has(step.strategy) : false;

  if (error && !step) return <ErrorNote message={error.message} onRetry={error.retry} />;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_19rem]">
      <div className="min-w-0">
        {isDemo && <DemoCoach stage={stage} />}
        <Card as="article" className="!p-6 sm:!p-9 min-h-[28rem]">
          {step && (
            <header className="mb-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="eyebrow num">Concept {String(step.conceptIndex).padStart(2, '0')} / {String(step.conceptCount).padStart(2, '0')}</div>
                <button className="text-xs text-muted hover:text-text underline" onClick={() => navigate(`/knowledge/${sessionId}`)}>Knowledge map</button>
              </div>
              <div className="mt-1 text-2xl font-semibold">{step.conceptTitle}</div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 rounded-full bg-surface-2 overflow-hidden" role="meter" aria-label="Concept mastery" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct(mastery)}>
                  <div className={cx('h-full rounded-full bar-fill', { green: 'bg-green', violet: 'bg-violet', amber: 'bg-amber', muted: 'bg-muted' }[toneFor(mastery)])} style={{ width: `${Math.max(2, pct(mastery))}%` }} />
                </div>
                <span className="num text-sm text-muted">{pct(mastery)}% mastery</span>
              </div>
            </header>
          )}

          {loading ? (
            <LiveActivity title={loading} fallback={['Analysing your learning profile…']} />
          ) : feedback && step ? (
            <>
              <FeedbackView feedback={feedback} onContinue={() => { setFeedback(null); shownAt.current = Date.now(); }}
                nextLabel={step.sessionComplete ? 'Finish' : feedback.advanced ? `Next concept: ${step.conceptTitle}` : `Continue: ${STRATEGY_LABEL[step.strategy].toLowerCase()}`} />
              {isDemo && demo.taught && <Closing onProfile={() => navigate('/profile')} onMap={() => navigate(`/knowledge/${sessionId}`)} />}
            </>
          ) : step ? (
            <div key={step.id} className="rise">
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <Chip tone="violet"><Icon name="shuffle" size={13} />{STRATEGY_LABEL[step.strategy]}</Chip>
                <SourceBadge source={step.source} verb="Written by" />
                {voice.supported && step.blocks.length > 0 && (
                  <button onClick={() => (voice.speaking ? voice.stop() : voice.speak(blocksToText(step.title, step.blocks)))} aria-pressed={voice.speaking}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-muted hover:text-text hover:bg-surface-2">
                    <Icon name="volume" size={15} />{voice.speaking ? 'Stop reading' : 'Read aloud'}
                  </button>
                )}
              </div>
              <h2 ref={heading} tabIndex={-1} className="text-3xl sm:text-4xl font-semibold outline-none">{step.title}</h2>
              {showWhy && (
                <p className="mt-3 flex gap-2 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm text-muted">
                  <span className="font-semibold text-violet-text shrink-0">Why this:</span><span className="flex-1">{step.reason}</span>
                  <button aria-label="Hide the reason" onClick={() => setShowWhy(false)} className="text-muted hover:text-text"><Icon name="x" size={14} /></button>
                </p>
              )}
              <div className="mt-7"><Blocks blocks={step.blocks} /></div>

              {step.sessionComplete ? (
                <Closing onProfile={() => navigate('/profile')} onMap={() => navigate(`/knowledge/${sessionId}`)} />
              ) : (
                <>
                  {step.interaction && (
                    <div className="mt-8 border-t border-line pt-7">
                      <InteractionView interaction={step.interaction} busy={!!loading} onSubmit={submit} sample={step.demoSample} />
                    </div>
                  )}
                  {error && <div className="mt-6"><ErrorNote message={error.message} onRetry={error.retry} /></div>}

                  <div className="mt-9 border-t border-line pt-6">
                    <div className="flex flex-wrap gap-2.5">
                      {isExplain && <Button variant="primary" size="lg" icon="check" onClick={() => send({ type: 'understood' }, 'Checking that it landed…')}>I understand</Button>}
                      <Button size="lg" onClick={() => send({ type: 'confused' }, 'Finding a clearer way in…')}>I'm confused</Button>
                      <Button size="lg" icon="shuffle" className="!border-violet/60 !text-violet-text" onClick={() => send({ type: 'another_way' }, 'Changing the teaching approach…')}>Teach me another way</Button>
                      {isExplain && <Button size="lg" onClick={() => send({ type: 'practice' }, 'Preparing practice…')}>Practice</Button>}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Ask for something specific">
                      <span className="text-xs text-muted mr-1">Or ask:</span>
                      {([['simpler', 'Make this simpler'], ['visual', 'Explain visually'], ['example', 'Give me an example'], ['test_me', 'Test me'], ['request_teach_back', 'Let me teach it back']] as const).map(([type, label]) => (
                        <button key={type} onClick={() => send({ type }, 'Adapting your lesson…')} className="rounded-full border border-line px-3 py-1.5 text-sm text-muted hover:text-text hover:border-muted transition">{label}</button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </Card>
      </div>

      <aside aria-label="Learning signal" className="space-y-4">
        <Card className="!p-5">
          <div className="flex items-center gap-4">
            <Ring value={mastery} size={72} />
            <div className="min-w-0">
              <div className="eyebrow">Current mastery estimate</div>
              <div className="mt-0.5 font-semibold truncate">{step?.conceptTitle ?? '…'}</div>
              <div className="text-xs text-muted">{conceptState?.recommendedAction}</div>
            </div>
          </div>
          {conceptState && conceptState.strategiesTried.length > 0 && (
            <div className="mt-4">
              <div className="eyebrow mb-2">Approaches tried on this concept</div>
              <ol className="flex flex-wrap gap-1.5 list-none p-0 m-0">
                {conceptState.strategiesTried.map((s, i) => <li key={i}><Chip tone={i === conceptState.strategiesTried.length - 1 ? 'violet' : 'muted'}>{STRATEGY_LABEL[s]}</Chip></li>)}
              </ol>
            </div>
          )}
        </Card>
        {profile && (
          <Card className="!p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="eyebrow">Observed learning response</div>
              <Chip tone="green"><Icon name="lock" size={12} />Local data</Chip>
            </div>
            <div className="mt-4"><ProfileBars profile={profile.profile} before={baseline.current} limit={5} /></div>
            <div className="mt-5 eyebrow mb-2">Current best pathway</div>
            <Pathway steps={profile.pathway} small />
            <p className="mt-4 text-xs text-muted">Estimates from {profile.profile.observations} interaction{profile.profile.observations === 1 ? '' : 's'}. Coloured numbers show change during this visit.</p>
          </Card>
        )}
      </aside>
    </div>
  );
}
