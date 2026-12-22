import type { Evaluation, LearnerState } from '../schemas.ts';

// Deterministic stand-ins used when no Gemma runtime is connected. They are
// labelled "local-rules" everywhere they surface: this is not a language model.

export interface LearnerSignals {
  event: string;
  /** Result of the answer just given, if any: 0..1. */
  lastScore?: number;
  mastery: number;
  confidence: number;
  wrongStreak: number;
  /** Times the learner asked for another approach on this concept. */
  switches: number;
  responseMs?: number;
  answerKind?: string;
}

export function classifyByRules(s: LearnerSignals): LearnerState {
  if (s.event === 'confused') return { state: 'confused', needs_cloud: false, note: 'Learner reported confusion.' };
  if (s.lastScore !== undefined) {
    if (s.lastScore < 0.5) {
      return { state: 'confused', needs_cloud: true, note: s.wrongStreak > 1 ? `Possible confusion: ${s.wrongStreak} misses in a row on this concept.` : 'Possible confusion detected: the last answer missed.' };
    }
    if (s.answerKind === 'mcq' && s.responseMs !== undefined && s.responseMs < 2500 && s.mastery < 0.5) {
      return { state: 'guessing', needs_cloud: false, note: 'Correct, but answered very quickly at low mastery. Treating it as weak evidence.' };
    }
    if (s.mastery >= 0.8) return { state: 'ready_to_advance', needs_cloud: false, note: 'Improvement detected: mastery is high enough to move on.' };
    return { state: 'progressing', needs_cloud: false, note: 'Improvement detected.' };
  }
  if (s.switches >= 2) return { state: 'confused', needs_cloud: false, note: 'Several approach changes requested: explanations so far are not landing.' };
  if (s.mastery >= 0.85) return { state: 'mastered', needs_cloud: false, note: 'Mastery estimate is high.' };
  return { state: 'progressing', needs_cloud: false, note: 'No difficulty signals.' };
}

const STOP = new Set('about above after again against also among because been before being between both could does doing down during each from further have having here into itself just more most much only other over same should some such than that their them then there these they this those through under until very were what when where which while will with would your'.split(' '));
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.slice(0, 5));

const label = (idea: string) => {
  const t = idea.length > 70 ? idea.slice(0, 70).replace(/\s+\S*$/, '') + '…' : idea;
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Rubric coverage: how many of the key ideas does the answer touch? A rough local estimate. */
export function evaluateByRules(conceptTitle: string, keyIdeas: string[], answer: string): Evaluation {
  const got = new Set(words(answer));
  const total = answer.trim().split(/\s+/).filter(Boolean).length;
  const covered: string[] = [], missing: string[] = [];
  for (const idea of keyIdeas) {
    const w = words(idea);
    const hit = w.filter((x) => got.has(x)).length;
    (w.length && hit / w.length >= 0.4 ? covered : missing).push(idea);
  }
  let understanding = keyIdeas.length ? (covered.length / keyIdeas.length) * 0.85 : 0.4;
  if (total < 8) understanding = Math.min(understanding, 0.25);
  const hedges = (answer.match(/\b(maybe|i think|not sure|i guess|probably|kind of|sort of)\b/gi) ?? []).length;
  return {
    concept: conceptTitle,
    understanding: Math.round(understanding * 100) / 100,
    confidence: Math.max(0.2, Math.min(0.9, 0.7 - hedges * 0.15)),
    right: covered.map(label),
    needs_work: missing.map(label),
    misconceptions: [],
    recommended_strategy: understanding >= 0.6 ? 'CHALLENGE' : missing.length > covered.length ? 'VISUAL_EXPLANATION' : 'STEP_BY_STEP',
    reason: `Local estimate: the answer touches ${covered.length} of ${keyIdeas.length} key ideas.`,
    message: understanding >= 0.6 ? 'Your answer covers most of the key ideas.' : 'Your answer covers some of the key ideas.',
  };
}
