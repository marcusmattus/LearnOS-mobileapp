import type { Dimension, KnowledgeState, LearningProfile, Strategy } from '../model.ts';
import { STRATEGIES } from '../model.ts';

export type Family = 'explain' | 'check' | 'produce';

export interface StrategySpec {
  family: Family;
  /** Which profile dimension this strategy exercises, and is credited to. */
  dimension: Dimension;
  /** What the lesson generator must produce. */
  brief: string;
  interaction: 'none' | 'mcq' | 'order' | 'free' | 'teach_back';
}

export const SPEC: Record<Strategy, StrategySpec> = {
  SIMPLE_EXPLANATION: { family: 'explain', dimension: 'written', interaction: 'none',
    brief: 'Two short "paragraph" blocks in plain language. No jargon without defining it.' },
  VISUAL_EXPLANATION: { family: 'explain', dimension: 'visual', interaction: 'none',
    brief: 'Lead with one "diagram" block (3-6 nodes that read left to right as a flow, each with a short detail), then one short "paragraph" that walks the eye through it.' },
  REAL_WORLD_ANALOGY: { family: 'explain', dimension: 'example', interaction: 'none',
    brief: 'One "analogy" block built on an everyday situation, then a "keypoints" block mapping each part of the analogy to the real concept, and where the analogy breaks down.' },
  STEP_BY_STEP: { family: 'explain', dimension: 'written', interaction: 'none',
    brief: 'One "steps" block: the mechanism as 3-6 ordered steps, each one sentence. Optionally a closing "paragraph".' },
  COMPARISON: { family: 'explain', dimension: 'abstraction', interaction: 'none',
    brief: 'One "compare" block contrasting the concept with what it is most often confused with, then a one-sentence "paragraph" stating the difference that matters.' },
  RECAP: { family: 'explain', dimension: 'retrieval', interaction: 'none',
    brief: 'One "keypoints" block of 3-5 takeaways, phrased so they are easy to recall.' },
  INTERACTIVE_EXAMPLE: { family: 'check', dimension: 'practical', interaction: 'order',
    brief: 'One "example" block setting up a concrete scenario, then an "order" interaction: 4-5 events of that scenario the learner must arrange. Give items in their CORRECT order.' },
  QUIZ: { family: 'check', dimension: 'retrieval', interaction: 'mcq',
    brief: 'No blocks beyond an optional one-line "paragraph". An "mcq" interaction with 4 options; wrong options must reflect plausible misconceptions.' },
  QUESTIONING: { family: 'check', dimension: 'conversation', interaction: 'free',
    brief: 'One short conversational "paragraph" that sets up a puzzle, then a "free" interaction asking one guiding question the learner can reason out. Include keyIdeas.' },
  PRACTICE: { family: 'produce', dimension: 'practical', interaction: 'free',
    brief: 'One "example" block with a realistic scenario, then a "free" interaction asking the learner to apply the concept to it. Include keyIdeas.' },
  CHALLENGE: { family: 'produce', dimension: 'abstraction', interaction: 'free',
    brief: 'One "paragraph" posing a harder what-if or edge case, then a "free" interaction. Include keyIdeas.' },
  TEACH_BACK: { family: 'produce', dimension: 'teachBack', interaction: 'teach_back',
    brief: 'One encouraging "paragraph", then a "teach_back" interaction asking the learner to explain the concept in their own words to a named imaginary audience. Include keyIdeas.' },
};

export const EXPLAIN = STRATEGIES.filter((s) => SPEC[s].family === 'explain' && s !== 'RECAP');

export interface SelectInput {
  profile: LearningProfile;
  ks: KnowledgeState;
  /** What just happened. */
  trigger: 'start' | 'understood' | 'confused' | 'another_way' | 'wrong' | 'correct' | 'weak_answer' | 'strong_answer' | 'simpler';
  current?: Strategy;
  /** Suggested by an evaluation. */
  hint?: Strategy;
  exclude?: Strategy[];
}

export interface Selection { strategy: Strategy; reason: string; ranked: { strategy: Strategy; score: number }[] }

const label = (s: Strategy) => s.toLowerCase().replace(/_/g, ' ');

/**
 * The local adaptation policy. Pure and deterministic, so it works offline and
 * can be unit-tested. Picks the candidate set from what just happened and how
 * far along the learner is, then ranks candidates by observed response.
 */
export function selectStrategy(input: SelectInput): Selection {
  const { profile, ks, trigger, current, hint } = input;
  const tried = new Set(ks.strategiesTried);
  const exclude = new Set(input.exclude ?? []);
  if (current) exclude.add(current);
  const m = ks.mastery;

  let pool: Strategy[];
  let why: string;
  switch (trigger) {
    case 'another_way': {
      pool = [...EXPLAIN, 'INTERACTIVE_EXAMPLE'];
      const fresh = pool.filter((s) => !tried.has(s));
      if (fresh.length) pool = fresh; // only repeat an approach once every one has been tried
      why = 'You asked for a different approach, so this deliberately changes the teaching method rather than rewording';
      break;
    }
    case 'confused':
    case 'wrong':
    case 'weak_answer': {
      pool = EXPLAIN.filter((s) => !tried.has(s));
      if (!pool.length) pool = [...EXPLAIN];
      const lastExplain = [...ks.strategiesTried].reverse().find((s) => SPEC[s].family === 'explain');
      why = trigger === 'confused' ? 'You said this was confusing'
        : trigger === 'wrong' && lastExplain ? `The ${label(lastExplain)} did not carry you through the check`
        : 'Your last answer showed a gap';
      break;
    }
    case 'simpler':
      pool = ['SIMPLE_EXPLANATION', 'REAL_WORLD_ANALOGY'];
      why = 'You asked for something simpler';
      break;
    case 'understood':
      pool = ['QUIZ', 'INTERACTIVE_EXAMPLE', 'QUESTIONING'];
      why = 'Saying "I understand" is a signal, not evidence yet, so this checks it';
      break;
    case 'correct':
    case 'strong_answer':
      if (m >= 0.55) { pool = ['TEACH_BACK', 'CHALLENGE']; why = 'That worked. Explaining it yourself is the strongest test'; }
      else { pool = ['PRACTICE', 'INTERACTIVE_EXAMPLE', 'QUESTIONING', 'QUIZ']; why = 'That worked, so this builds on it with something more active'; }
      break;
    default:
      if (m < 0.35) { pool = [...EXPLAIN]; why = 'This concept is new to you'; }
      else if (m < 0.6) { pool = ['INTERACTIVE_EXAMPLE', 'PRACTICE', 'QUIZ', 'QUESTIONING']; why = 'You have the basics, so this moves to practice'; }
      else { pool = ['TEACH_BACK', 'CHALLENGE', 'PRACTICE']; why = 'You are close to mastery on this'; }
  }
  let candidates = pool.filter((s) => !exclude.has(s));
  if (!candidates.length) candidates = pool.length > 1 ? pool.filter((s) => s !== current) : pool;

  const ranked = candidates.map((strategy) => {
    const spec = SPEC[strategy];
    const stat = profile.strategyStats[strategy];
    let score = profile.responses[spec.dimension] * 0.6
      + (stat && stat.tries > 0 ? stat.effectiveness : 0.5) * 0.25
      + (tried.has(strategy) ? 0 : 0.15);
    if (strategy === hint) score += 0.2;
    if (strategy === 'CHALLENGE' && profile.preferredComplexity < 3) score -= 0.2;
    if (strategy === 'COMPARISON' && profile.responses.abstraction < 0.5) score -= 0.1;
    if (strategy === 'TEACH_BACK' && trigger !== 'start') score += 0.1;
    return { strategy, score: Math.round(score * 1000) / 1000 };
  }).sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const dim = SPEC[best.strategy].dimension;
  const pctResp = Math.round(profile.responses[dim] * 100);
  const basis = best.strategy === hint
    ? 'the evaluation of your last answer pointed here'
    : `your observed response to this kind of teaching is ${pctResp}%`;
  return { strategy: best.strategy, reason: `${why}. Trying ${label(best.strategy)} because ${basis}.`, ranked };
}

/** The pathway shown on the profile: the order LearnOS would currently try things in. */
export function bestPathway(profile: LearningProfile): Strategy[] {
  const rank = (pool: Strategy[]) => [...pool].sort((a, b) => profile.responses[SPEC[b].dimension] - profile.responses[SPEC[a].dimension]);
  const explain = rank(EXPLAIN.filter((s) => s !== 'COMPARISON' && s !== 'STEP_BY_STEP' || profile.responses.written > 0.7));
  const active = rank(['INTERACTIVE_EXAMPLE', 'QUESTIONING', 'QUIZ']);
  return [explain[0], explain[1], active[0], 'TEACH_BACK'];
}
