import type { Concept } from '../../model.ts';
import { MisconceptionSchema } from '../schemas.ts';
import { generateJson } from './geminiClient.ts';
import { HOUSE_RULES, describeConcept, fence } from './prompts.ts';

const SYSTEM = `${HOUSE_RULES}
A learner answered a question incorrectly. Work out what they most likely believe that led to this answer.
Be specific to the answer they gave. Recommend the teaching strategy most likely to correct that belief.`;

export async function detectMisconception(concept: Concept, question: string, given: string, correct: string) {
  return generateJson(
    { task: 'Misconception analysis', status: 'Working out what caused the mix-up…' },
    MisconceptionSchema, SYSTEM,
    `${describeConcept(concept)}\n\nQuestion: ${question}\nCorrect answer: ${correct}\n${fence('learner_answer', given.slice(0, 1500))}`,
  );
}
