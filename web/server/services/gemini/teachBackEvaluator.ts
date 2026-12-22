import type { Concept } from '../../model.ts';
import { EvaluationSchema, type Evaluation } from '../schemas.ts';
import { generateJson } from './geminiClient.ts';
import { HOUSE_RULES, describeConcept, fence } from './prompts.ts';

const SYSTEM = `${HOUSE_RULES}
You evaluate a learner's free-text answer for demonstrated understanding.
Judge the ideas, not the phrasing, spelling or length. Informal wording that is correct counts as correct.
"understanding" is 0 to 1: 0.3 means the gist only, 0.6 means the main idea with gaps, 0.85+ means they could teach it.
"right" and "needs_work" are short labels of two to five words (for example "Main purpose", "The mechanism").
List a misconception only if the answer actually states something wrong.
"recommended_strategy" is the teaching approach most likely to close the largest gap.`;

export async function evaluateFreeText(concept: Concept, prompt: string, keyIdeas: string[], answer: string, mode: 'teach_back' | 'free'): Promise<Evaluation> {
  return generateJson(
    { task: mode === 'teach_back' ? 'Teach-back evaluation' : 'Answer evaluation', status: 'Testing your understanding…' },
    EvaluationSchema, SYSTEM,
    `${describeConcept(concept)}\n\nThe learner was asked: ${prompt}\nA strong answer would cover: ${keyIdeas.join('; ')}\n\n${fence('learner_answer', answer.slice(0, 4000))}`,
  );
}
