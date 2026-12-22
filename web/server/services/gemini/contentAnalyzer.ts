import type { Part } from '@google/genai';
import { AnalysisSchema, type Analysis } from '../schemas.ts';
import { generateJson } from './geminiClient.ts';
import { HOUSE_RULES, fence } from './prompts.ts';

export interface Material {
  text?: string;
  /** Topic the learner typed when they have no material. */
  topic?: string;
  file?: { mimeType: string; base64: string; name: string };
  level?: string;
}

const SYSTEM = `${HOUSE_RULES}
You analyse learning material and return the structure needed to teach it.
Extract the 5 to 8 concepts that matter most, ordered so that prerequisites come before the concepts that depend on them.
"prerequisites", "related" and "parent" must reuse the exact titles of other concepts in your list.
For every concept write a complete teaching kit: it is used to teach the concept in several different ways, so each part must stand on its own.
If the material is thin, use your own knowledge of the subject to fill the kit accurately.`;

/** Multimodal: text, PDF and images all go to Gemini as-is; it reads diagrams and scanned notes directly. */
export async function analyseMaterial(m: Material): Promise<Analysis> {
  const parts: Part[] = [];
  if (m.file) parts.push({ inlineData: { mimeType: m.file.mimeType, data: m.file.base64 } });
  if (m.text) parts.push({ text: fence('material', m.text.slice(0, 60_000)) });
  parts.push({
    text: m.file || m.text
      ? `Analyse this learning material${m.topic ? ` (the learner calls it "${m.topic.slice(0, 80)}")` : ''}.${m.level ? ` Target level: ${m.level}.` : ''}`
      : `The learner has no material. They want to learn about: ${fence('material', (m.topic ?? '').slice(0, 200))}\nBuild the concept structure for a solid introduction.${m.level ? ` Target level: ${m.level}.` : ''}`,
  });
  return generateJson({ task: 'Content analysis + knowledge extraction', status: 'Understanding the material…', timeoutMs: 120_000 }, AnalysisSchema, SYSTEM, parts);
}
