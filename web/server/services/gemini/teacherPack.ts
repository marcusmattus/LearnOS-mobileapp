import type { Concept } from '../../model.ts';
import { TeacherSchema } from '../schemas.ts';
import { generateJson } from './geminiClient.ts';
import { HOUSE_RULES } from './prompts.ts';

export interface TeacherOptions { subject?: string; age?: string; level?: string; difficulty?: string; objective?: string }

export async function generateTeacherPack(topic: string, summary: string, concepts: Concept[], o: TeacherOptions) {
  return generateJson(
    { task: 'Teacher pack generation', status: 'Building the lesson pack…', timeoutMs: 60_000 },
    TeacherSchema,
    `${HOUSE_RULES}\nYou help a teacher turn material into a classroom-ready lesson. Write for the teacher. The lesson is plain prose with paragraph breaks, sized for one session.`,
    `Topic: ${topic}\nSummary: ${summary}\nConcepts: ${concepts.map((c) => `${c.title} (${c.description})`).join('; ')}\n`
    + `Subject: ${o.subject || 'not given'}\nLearner age: ${o.age || 'not given'}\nLevel: ${o.level || 'not given'}\nDifficulty: ${o.difficulty || 'not given'}\nLearning objective: ${o.objective || 'derive from the material'}`,
  );
}
