import { randomUUID } from 'node:crypto';
import type {
  Concept, Feedback, KnowledgeState, LearnerEvent, LearningProfile, LearningSession, Source, Step, Strategy, User,
} from '../model.ts';
import { toPublic, type Interaction } from '../model.ts';
import { DEMO_TEACH_BACK } from '../demo/blockchain.ts';
import { runAdaptiveAgent } from '../services/gemini/adaptiveReasoner.ts';
import { geminiAvailable } from '../services/gemini/geminiClient.ts';
import { detectMisconception } from '../services/gemini/misconceptionDetector.ts';
import { evaluateFreeText } from '../services/gemini/teachBackEvaluator.ts';
import { classifyLearnerState, evaluateLocally } from '../services/gemma/index.ts';
import type { Evaluation } from '../services/schemas.ts';
import { repo } from '../store.ts';
import { status, trace } from '../trace.ts';
import { addEvidence, nextMastery, observe, observeConfidence, type EvidenceKind } from './profile.ts';
import { SPEC, selectStrategy, type SelectInput } from './strategies.ts';
import { MASTERED, engineTool, recommendNextConcept, recommendedAction, runPlanningTool, toolFor, type TurnContext } from './tools.ts';

/**
 * The Learning Intelligence Engine: the hybrid control plane.
 *
 *   learner event
 *     → MEASURE   evaluate what the learner just did          (local for closed answers, Gemini for free text)
 *     → CLASSIFY  read the learner's state                    (Gemma, on device)
 *     → DIAGNOSE  analyse a misconception when one is likely  (Gemini, only when Gemma flags it)
 *     → UPDATE    mastery + learning profile                  (local)
 *     → DECIDE    which strategies fit this moment            (local policy)
 *     → PLAN      agent picks tools and presents a step       (Gemini function calling, local planner offline)
 *
 * Learner-state data stays on the device. The cloud sees the concept, the
 * learner's answer text when it needs evaluating, and response estimates.
 */

const shuffle = <T,>(a: T[]): T[] => {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.every((x, i) => x === a[i]) && a.length > 1 ? [...a.slice(1), a[0]] : out;
};
const label = (s: Strategy) => s.toLowerCase().replace(/_/g, ' ');

export class EngineError extends Error { constructor(message: string, readonly statusCode = 400) { super(message); } }

function load(sessionId: string, userId: string) {
  const session = repo.getSession(sessionId);
  if (!session || session.userId !== userId) throw new EngineError('That learning session no longer exists.', 404);
  const user = repo.getUser(userId);
  const profile = repo.getProfile(userId);
  if (!user || !profile) throw new EngineError('Create a learning profile first.', 409);
  const concepts = session.conceptIds.map((id) => repo.getConcept(id)).filter((c): c is Concept => !!c);
  if (!concepts.length) throw new EngineError('This session has no concepts.', 409);
  const states = new Map(concepts.map((c) => [c.id, repo.getKnowledge(userId, c.id)]));
  return { session, user, profile, concepts, states };
}

interface Measured {
  profile: LearningProfile;
  ks: KnowledgeState;
  trigger: SelectInput['trigger'];
  feedback?: Feedback;
  hint?: Strategy;
  focus?: string;
  forced?: Strategy;
  forcedReason?: string;
}

/** MEASURE + CLASSIFY + DIAGNOSE + UPDATE for an answer to the step on screen. */
async function measureAnswer(
  concept: Concept, ks: KnowledgeState, profile: LearningProfile, interaction: Interaction, strategy: Strategy, event: LearnerEvent, online: boolean,
): Promise<Measured> {
  const from = ks.mastery;
  let score: number;
  let kind: EvidenceKind;
  let fb: Omit<Feedback, 'masteryFrom' | 'masteryTo' | 'detectedBy'>;
  let hint: Strategy | undefined;
  let focus: string | undefined;
  let given = '', correctText = '';

  if (interaction.type === 'mcq') {
    kind = 'mcq';
    const idx = typeof event.answer === 'number' ? event.answer : -1;
    const ok = idx === interaction.correctIndex;
    score = ok ? 1 : 0;
    given = interaction.options?.[idx] ?? '(no answer)';
    correctText = interaction.options?.[interaction.correctIndex ?? 0] ?? '';
    engineTool('evaluate_answer', { reason: ok ? 'Correct option chosen.' : 'Incorrect option chosen.' });
    fb = {
      correct: ok, understanding: score, confidence: event.confidence ?? ks.confidence,
      right: [], needsWork: [], misconceptions: [], evaluatedBy: 'local-rules',
      message: ok ? (interaction.explanation || 'You chose the right answer.') : `The answer is "${correctText}". ${interaction.explanation ?? ''}`.trim(),
    };
  } else if (interaction.type === 'order') {
    kind = 'order';
    const answer = Array.isArray(event.answer) ? event.answer : [];
    const items = interaction.items ?? [];
    const hits = items.filter((it, i) => answer[i] === it).length;
    score = items.length ? hits / items.length : 0;
    const ok = score >= 0.99;
    given = answer.join(' → ');
    correctText = items.join(' → ');
    engineTool('evaluate_answer', { reason: `${hits} of ${items.length} positions correct.` });
    fb = {
      correct: ok, understanding: score, confidence: event.confidence ?? ks.confidence,
      right: ok ? ['Sequence is correct'] : hits ? [`${hits} of ${items.length} steps in place`] : [],
      needsWork: ok ? [] : ['Order of the steps'], misconceptions: [], evaluatedBy: 'local-rules',
      message: ok ? 'That is the right order.' : `Close. The order is: ${items.map((x, i) => `${i + 1}. ${x}`).join('  ')}`,
    };
  } else {
    kind = interaction.type === 'teach_back' ? 'teach_back' : 'free';
    const text = typeof event.answer === 'string' ? event.answer.trim() : '';
    if (text.length < 3) throw new EngineError('Write or say a few words first, then submit.');
    given = text;
    const keyIdeas = interaction.keyIdeas?.length ? interaction.keyIdeas : concept.kit.keyIdeas;
    let ev: Evaluation | null = null;
    let by: Source = 'gemini';
    if (online) {
      try { ev = await evaluateFreeText(concept, interaction.prompt, keyIdeas, text, kind === 'teach_back' ? 'teach_back' : 'free'); }
      catch { status('Cloud AI is unavailable. Evaluating on this device instead.'); }
    }
    if (!ev) { const local = await evaluateLocally(concept, interaction.prompt, keyIdeas, text); ev = local.data; by = local.source; }
    engineTool(kind === 'teach_back' ? 'evaluate_teach_back' : 'evaluate_answer', { reason: ev.reason });
    score = ev.understanding;
    hint = ev.recommended_strategy;
    focus = ev.needs_work.join('; ') || undefined;
    fb = {
      understanding: ev.understanding, confidence: ev.confidence, right: ev.right, needsWork: ev.needs_work,
      misconceptions: ev.misconceptions, message: ev.message, evaluatedBy: by,
    };
  }

  // CLASSIFY: local, on device.
  let priorMisses = 0;
  for (const e of [...ks.evidence].reverse()) { if (e.kind !== 'self_report' && e.delta <= 0) priorMisses++; else break; }
  const local = await classifyLearnerState({
    event: event.type, lastScore: score, mastery: from, confidence: fb.confidence,
    wrongStreak: score < 0.5 ? priorMisses + 1 : 0,
    switches: 0, responseMs: event.responseMs, answerKind: interaction.type,
  });

  // DIAGNOSE: only escalate to the cloud when the local layer says it is worth it.
  if ((kind === 'mcq' || kind === 'order') && score < 0.99) {
    if (local.data.needs_cloud && online) {
      try {
        const d = await detectMisconception(concept, interaction.prompt, given, correctText);
        engineTool('detect_misconception', { reason: d.reason });
        fb.misconceptions = [d.misconception];
        hint = d.recommended_strategy;
        focus = d.misconception;
      } catch { /* keep the local result */ }
    }
    if (!fb.misconceptions.length && kind === 'mcq') { fb.misconceptions = [concept.kit.misconception]; focus = concept.kit.misconception; }
  }

  // UPDATE: mastery, then the profile. A "guessing" read halves the weight of a correct answer.
  const weight = local.data.state === 'guessing' ? 0.5 : 1;
  let to = nextMastery(from, kind, score);
  if (weight < 1 && to > from) to = from + (to - from) * weight;
  let nextKs = addEvidence(ks, kind, `${label(strategy)}: ${fb.message.slice(0, 120)}`, to);
  nextKs.confidence = Math.max(0, Math.min(1, ks.confidence + 0.4 * (fb.confidence - ks.confidence)));
  nextKs.misconceptions = score >= 0.7 ? [] : [...new Set([...fb.misconceptions, ...ks.misconceptions])].slice(0, 3);
  engineTool('update_mastery', { masteryFrom: from, masteryTo: to, strategy });

  let nextProfile = observe(profile, strategy, score, weight);
  // A check also tells us how well the explanation before it worked.
  if (SPEC[strategy].family !== 'explain') {
    const lastExplain = [...ks.strategiesTried].reverse().find((s) => SPEC[s].family === 'explain');
    if (lastExplain) nextProfile = observe(nextProfile, lastExplain, score, 0.75 * weight);
  }
  nextProfile = observeConfidence(nextProfile, fb.confidence);
  engineTool('update_learning_profile', { reason: local.data.note });

  const strong = kind === 'mcq' || kind === 'order' ? score >= 0.99 : score >= 0.7;
  const trigger: SelectInput['trigger'] = kind === 'mcq' || kind === 'order' ? (strong ? 'correct' : 'wrong') : strong ? 'strong_answer' : 'weak_answer';
  return {
    profile: nextProfile, ks: nextKs, trigger, hint, focus,
    feedback: { ...fb, masteryFrom: from, masteryTo: to, detectedBy: local.source },
  };
}

/** Signals that are not answers: button presses on the lesson canvas. */
async function measureSignal(ks: KnowledgeState, profile: LearningProfile, current: Strategy | undefined, event: LearnerEvent): Promise<Measured> {
  const m: Measured = { profile, ks, trigger: 'start' };
  switch (event.type) {
    case 'understood':
      m.trigger = 'understood';
      m.ks = addEvidence(ks, 'self_report', 'Said "I understand"', nextMastery(ks.mastery, 'self_report', 0.9));
      m.profile = observeConfidence(profile, 0.8);
      break;
    case 'confused':
      m.trigger = 'confused';
      m.ks = { ...addEvidence(ks, 'self_report', 'Said "I\'m confused"', nextMastery(ks.mastery, 'self_report', 0.1)), confidence: Math.max(0, ks.confidence - 0.15) };
      m.profile = observeConfidence(current ? observe(profile, current, 0.15) : profile, 0.25);
      break;
    case 'another_way':
      m.trigger = 'another_way';
      // Asking for a different approach is itself a signal about the current one.
      if (current) m.profile = observe(profile, current, 0.3, 0.5);
      break;
    case 'simpler':
      m.trigger = 'simpler';
      m.profile = { ...profile, preferredComplexity: Math.max(1, profile.preferredComplexity - 1), updatedAt: new Date().toISOString() };
      break;
    case 'visual': m.forced = 'VISUAL_EXPLANATION'; m.forcedReason = 'You asked to see this visually.'; break;
    case 'example': m.forced = 'REAL_WORLD_ANALOGY'; m.forcedReason = 'You asked for an example.'; break;
    case 'test_me': m.forced = 'QUIZ'; m.forcedReason = 'You asked to be tested.'; break;
    case 'practice': m.forced = 'PRACTICE'; m.forcedReason = 'You asked to practise.'; break;
    case 'request_teach_back': m.forced = 'TEACH_BACK'; m.forcedReason = 'You asked to teach it back.'; break;
  }
  if (event.type === 'confused' || event.type === 'another_way') {
    const switches = ks.strategiesTried.filter((s) => SPEC[s].family === 'explain').length;
    await classifyLearnerState({ event: event.type, mastery: ks.mastery, confidence: m.ks.confidence, wrongStreak: 0, switches });
  }
  return m;
}

export async function handleEvent(sessionId: string, userId: string, event: LearnerEvent): Promise<Step> {
  const { session, user, concepts, states, ...rest } = load(sessionId, userId);
  let profile = rest.profile;
  const pending = repo.getPending(sessionId);
  const online = geminiAvailable();

  // Resume: reopening a session shows the step that was on screen.
  if (event.type === 'start' && pending && !session.completedAt) return pending.step;

  let concept = concepts.find((c) => c.id === session.currentConcept) ?? concepts[0];
  if ((event.type === 'select_concept' || event.type === 'next_concept') && event.conceptId) {
    concept = concepts.find((c) => c.id === event.conceptId) ?? concept;
  } else if (event.type === 'next_concept') {
    concept = recommendNextConcept(concepts, states, concept.id) ?? concept;
  }
  let ks = states.get(concept.id)!;
  const onScreen = pending && pending.step.conceptId === concept.id ? pending : null;
  const current = onScreen?.step.strategy;

  repo.addEvent({ id: randomUUID(), userId, sessionId, eventType: event.type, strategy: current, timestamp: new Date().toISOString() });
  status('Analysing your learning profile…');

  // ---- MEASURE / CLASSIFY / DIAGNOSE / UPDATE --------------------------------
  let measured: Measured;
  if (event.type === 'answer' || event.type === 'teach_back') {
    if (!onScreen?.interaction || event.stepId !== onScreen.step.id) throw new EngineError('That question is no longer active. Continue from the current step.', 409);
    measured = await measureAnswer(concept, ks, profile, onScreen.interaction, onScreen.step.strategy, event, online);
    repo.addEvent({ id: randomUUID(), userId, sessionId, eventType: 'result', strategy: current, result: String(Math.round(measured.feedback!.understanding * 100)), timestamp: new Date().toISOString() });
  } else {
    measured = await measureSignal(ks, profile, current, event);
  }
  profile = measured.profile;
  ks = { ...measured.ks, recommendedAction: recommendedAction(measured.ks) };
  states.set(concept.id, ks);
  repo.saveProfile(profile);
  repo.saveKnowledge(ks);
  let { trigger, hint, focus } = measured;
  let avoid = onScreen ? [onScreen.step.title] : [];

  // ---- Advance when the concept is mastered -----------------------------------
  const finishedConcept = concept;
  const produced = current && SPEC[current].family === 'produce';
  if (measured.feedback && ((trigger === 'strong_answer' && produced && ks.mastery >= 0.65) || ks.mastery >= 0.85)) {
    const next = recommendNextConcept(concepts, states, concept.id);
    engineTool('recommend_next_concept', { reason: next ? `Next: ${next.title}` : 'All concepts mastered.' });
    if (!next) return complete(session, concepts, states, finishedConcept, measured.feedback, userId);
    concept = next; ks = states.get(next.id)!;
    trigger = 'start'; hint = undefined; focus = undefined; avoid = [];
  }

  // ---- DECIDE: local policy sets what is on the table this turn ----------------
  const selectFor = concept === finishedConcept ? current : undefined;
  let selection = selectStrategy({ profile, ks, trigger, current: selectFor, hint });
  let allowed = selection.ranked.map((r) => r.strategy);

  let forced = measured.forced, forcedReason = measured.forcedReason;
  if (session.isDemo && !forced) {
    // Demo Mode pins two moments so the story is repeatable: a plain first explanation, then a checkable question.
    if (trigger === 'start' && !ks.strategiesTried.length) { forced = 'SIMPLE_EXPLANATION'; forcedReason = 'Starting with a plain explanation as a baseline, to see how you respond before adapting.'; }
    else if (trigger === 'understood' && !ks.strategiesTried.includes('QUIZ')) { forced = 'QUIZ'; forcedReason = 'Saying "I understand" is a signal, not evidence yet. A quick check will tell us.'; }
  }
  if (forced) { allowed = [forced]; selection = { strategy: forced, reason: forcedReason!, ranked: [{ strategy: forced, score: 1 }] }; }

  trace({
    status: 'Finding the best explanation…', route: 'local', model: 'local adaptation policy', task: 'Strategy ranking', latencyMs: 0,
    strategy: selection.strategy, reason: selection.reason,
  });

  // ---- PLAN: the agent picks tools and presents a step --------------------------
  const ctx: TurnContext = { user, session, profile, concept, ks, concepts, states, trigger, current: selectFor, hint, focus, allowed, selection, online, avoid };
  if (online && allowed.length > 1) {
    try { await runAdaptiveAgent(ctx); }
    catch { status('Cloud AI is unavailable. Continuing in offline learning mode.'); ctx.online = false; }
  }
  if (!ctx.result) await runPlanningTool(ctx, toolFor(selection.strategy), { strategy: selection.strategy, reason: selection.reason }, 'local');
  if (!ctx.result) throw new EngineError('Could not prepare the next step. Please try again.', 500);
  const { lesson, strategy, reason, source } = ctx.result;

  // ---- Persist and present ----------------------------------------------------
  ks = { ...ks, strategiesTried: [...ks.strategiesTried, strategy], lastReviewed: new Date().toISOString() };
  ks.recommendedAction = recommendedAction(ks);
  repo.saveKnowledge(ks);
  states.set(concept.id, ks);
  const mastery = concepts.reduce((sum, c) => sum + (states.get(c.id)?.mastery ?? 0), 0) / concepts.length;
  repo.saveSession({ ...session, currentConcept: concept.id, mastery });

  const interaction = lesson.interaction;
  const step: Step = {
    id: randomUUID(), sessionId, conceptId: concept.id, conceptTitle: concept.title,
    conceptIndex: concepts.indexOf(concept) + 1, conceptCount: concepts.length,
    strategy, title: lesson.title, blocks: lesson.blocks, reason, source,
    interaction: interaction && toPublic(interaction, interaction.type === 'order' ? shuffle(interaction.items ?? []) : undefined),
    feedback: measured.feedback && { ...measured.feedback, conceptTitle: finishedConcept.title, advanced: concept !== finishedConcept },
    demoSample: session.isDemo && interaction?.type === 'teach_back'
      ? (/consensus/i.test(concept.title) ? DEMO_TEACH_BACK : `I think ${concept.title.toLowerCase()} is about ${concept.kit.keyIdeas[0]}, but I am not sure how the rest works.`)
      : undefined,
  };
  repo.setPending(sessionId, { step, interaction, issuedAt: Date.now() });
  trace({
    status: 'Your next step is ready', route: 'engine', model: source === 'gemini' ? 'Gemini' : source === 'gemma' ? 'Gemma' : 'stored teaching kit',
    task: 'Step presented', strategy, reason, masteryFrom: measured.feedback?.masteryFrom, masteryTo: measured.feedback?.masteryTo,
  });
  return step;
}

function complete(session: LearningSession, concepts: Concept[], states: Map<string, KnowledgeState>, last: Concept, feedback: Feedback, userId: string): Step {
  const mastery = concepts.reduce((sum, c) => sum + (states.get(c.id)?.mastery ?? 0), 0) / concepts.length;
  repo.saveSession({ ...session, mastery, completedAt: new Date().toISOString() });
  repo.addEvent({ id: randomUUID(), userId, sessionId: session.id, eventType: 'session_complete', timestamp: new Date().toISOString() });
  const step: Step = {
    id: randomUUID(), sessionId: session.id, conceptId: last.id, conceptTitle: last.title, conceptIndex: concepts.length, conceptCount: concepts.length,
    strategy: 'RECAP', title: `You have mastered ${session.topic}`, source: 'local-rules',
    reason: 'Every concept in this pathway is at mastery.',
    blocks: [{ type: 'keypoints', title: 'What you can now explain', items: concepts.map((c) => c.title) }],
    feedback: { ...feedback, conceptTitle: last.title, advanced: false }, sessionComplete: true,
  };
  repo.setPending(session.id, { step, issuedAt: Date.now() });
  return step;
}

export function knowledgeMap(sessionId: string, userId: string) {
  const { session, concepts, states } = load(sessionId, userId);
  return { session, concepts: concepts.map(publicConcept), states: concepts.map((c) => ({ ...states.get(c.id)!, recommendedAction: recommendedAction(states.get(c.id)!) })) };
}

/** Concepts go to the browser without the quiz answer key. */
export const publicConcept = (c: Concept): Concept => ({ ...c, kit: { ...c.kit, quiz: { ...c.kit.quiz, correctIndex: -1, explanation: '' } } });
