import type { Concept, KnowledgeState, LearningProfile, Strategy } from '../../model.ts';
import { STRATEGY_LABEL } from '../../model.ts';
import { SPEC } from '../../engine/strategies.ts';
import { LessonSchema, type LessonOut } from '../schemas.ts';
import { generateJson } from './geminiClient.ts';
import { HOUSE_RULES, describeConcept, describeLearner } from './prompts.ts';

export interface LessonRequest {
  concept: Concept;
  strategy: Strategy;
  profile: LearningProfile;
  ks: KnowledgeState;
  /** What to focus on, e.g. the part a teach-back missed. */
  focus?: string;
  /** Titles of lessons already shown for this concept, so content is not repeated. */
  avoid?: string[];
}

export function lessonSystemPrompt(strategy: Strategy) {
  return `${HOUSE_RULES}
You write one lesson step using exactly one teaching strategy: ${strategy} (${STRATEGY_LABEL[strategy]}).
Required shape: ${SPEC[strategy].brief}
${SPEC[strategy].interaction === 'none' ? 'Do not include an interaction.' : `Include exactly one interaction of type "${SPEC[strategy].interaction}".`}
The strategy is the point: the same concept must feel genuinely different under a different strategy, not reworded.
Keep it short enough to read in under a minute. Adapt vocabulary and depth to the learner described.`;
}

export function lessonUserPrompt(r: LessonRequest) {
  return [
    describeConcept(r.concept), '', 'Learner:', describeLearner(r.profile, r.ks),
    r.focus ? `\nFocus this step on: ${r.focus}` : '',
    r.avoid?.length ? `\nDo not reuse the examples or framing from these earlier steps: ${r.avoid.join(' | ')}` : '',
  ].join('\n');
}

export async function generateLesson(r: LessonRequest): Promise<LessonOut> {
  const visual = r.strategy === 'VISUAL_EXPLANATION';
  return generateJson(
    { task: `Lesson generation (${r.strategy})`, status: visual ? 'Drawing a visual explanation…' : 'Writing your next step…' },
    LessonSchema, lessonSystemPrompt(r.strategy), lessonUserPrompt(r),
  );
}
