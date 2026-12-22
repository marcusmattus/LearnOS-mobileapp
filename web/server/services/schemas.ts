import { z } from 'zod';
import { STRATEGIES } from '../model.ts';

// Every model output is declared here, requested as structured JSON, and
// re-validated with the same schema when it comes back. Nothing a model
// returns is trusted until it has parsed.

const str = (max: number) => z.string().trim().min(1).max(max);
const unit = z.number().min(0).max(1);

export const KitSchema = z.object({
  simple: str(700).describe('Two or three plain-language sentences a newcomer would follow.'),
  analogy: z.object({ title: str(80), text: str(600) }).describe('An everyday real-world analogy.'),
  steps: z.array(str(240)).min(3).max(6).describe('How it works, as an ordered sequence.'),
  diagram: z.array(z.object({ label: str(40), detail: str(140) })).min(3).max(6)
    .describe('Nodes of a left-to-right flow diagram that explains the concept visually.'),
  example: str(600).describe('One concrete worked example.'),
  compare: z.object({
    left: z.object({ title: str(60), points: z.array(str(160)).min(2).max(4) }),
    right: z.object({ title: str(60), points: z.array(str(160)).min(2).max(4) }),
  }).describe('This concept contrasted with the thing it is most often confused with.'),
  keyPoints: z.array(str(200)).min(3).max(5),
  quiz: z.object({
    prompt: str(300),
    options: z.array(str(200)).length(4),
    correctIndex: z.number().int().min(0).max(3),
    explanation: str(400),
  }).describe('One multiple-choice question whose wrong options reflect real misconceptions.'),
  keyIdeas: z.array(str(120)).min(3).max(5).describe('Ideas a correct explanation in the learner\'s own words would contain.'),
  misconception: str(240).describe('The most common misunderstanding of this concept.'),
});

export const AnalysisSchema = z.object({
  topic: str(80),
  summary: str(700),
  objectives: z.array(str(200)).min(2).max(6),
  concepts: z.array(z.object({
    title: str(60),
    description: str(400),
    difficulty: z.number().int().min(1).max(5),
    prerequisites: z.array(str(60)).max(4).describe('Titles of other concepts in this list that must be understood first.'),
    related: z.array(str(60)).max(4).describe('Titles of other concepts in this list that are closely related.'),
    parent: z.string().max(60).optional().describe('Title of the broader concept this is a sub-concept of, if any.'),
    terms: z.array(str(40)).max(6),
    kit: KitSchema,
  })).min(3).max(8),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

const BlockSchema = z.object({
  type: z.enum(['paragraph', 'steps', 'analogy', 'diagram', 'compare', 'keypoints', 'example']),
  title: z.string().max(100).optional(),
  text: z.string().max(1200).optional(),
  items: z.array(str(300)).max(8).optional(),
  nodes: z.array(z.object({ label: str(40), detail: str(160) })).max(7).optional(),
  left: z.object({ title: str(60), points: z.array(str(200)).max(5) }).optional(),
  right: z.object({ title: str(60), points: z.array(str(200)).max(5) }).optional(),
});

export const InteractionSchema = z.object({
  type: z.enum(['mcq', 'order', 'free', 'teach_back']),
  prompt: str(400),
  options: z.array(str(240)).min(2).max(5).optional(),
  correctIndex: z.number().int().min(0).max(4).optional(),
  items: z.array(str(200)).min(3).max(6).optional().describe('order: the items in their CORRECT order.'),
  keyIdeas: z.array(str(160)).max(6).optional().describe('free / teach_back: ideas a good answer contains.'),
  explanation: z.string().max(500).optional(),
});

export const LessonSchema = z.object({
  title: str(100),
  blocks: z.array(BlockSchema).min(1).max(5),
  interaction: InteractionSchema.optional(),
});
export type LessonOut = z.infer<typeof LessonSchema>;

export const EvaluationSchema = z.object({
  concept: str(100),
  understanding: unit,
  confidence: unit.describe('How confident the learner sounds, inferred from their wording.'),
  right: z.array(str(160)).max(5).describe('What the learner got right, as short labels.'),
  needs_work: z.array(str(160)).max(5).describe('What is missing or shaky, as short labels.'),
  misconceptions: z.array(str(240)).max(3),
  recommended_strategy: z.enum(STRATEGIES),
  reason: str(300),
  message: str(400).describe('One or two warm sentences said directly to the learner.'),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export const MisconceptionSchema = z.object({
  misconception: str(240),
  likely_cause: str(240),
  recommended_strategy: z.enum(STRATEGIES),
  reason: str(300),
});

export const LearnerStateSchema = z.object({
  state: z.enum(['confused', 'guessing', 'progressing', 'ready_to_advance', 'mastered']),
  needs_cloud: z.boolean().describe('True if a deeper analysis of a misconception is worth a cloud call.'),
  note: str(200),
});
export type LearnerState = z.infer<typeof LearnerStateSchema>;

export const TeacherSchema = z.object({
  title: str(100),
  objectives: z.array(str(200)).min(2).max(5),
  lesson: str(2500),
  activities: z.array(str(300)).min(2).max(4),
  practice: z.array(str(300)).min(2).max(4),
  teachBack: str(300),
});

export const toJsonSchema = (s: z.ZodType) => z.toJSONSchema(s, { target: 'draft-7' });

// Gemini's structured output accepts a subset of JSON Schema. Anything outside it is
// stripped before sending; the full schema is still enforced locally when the reply comes back.
const GEMINI_KEYS = new Set(['type', 'format', 'title', 'description', 'enum', 'items', 'prefixItems', 'minItems', 'maxItems', 'minimum', 'maximum', 'anyOf', 'oneOf', 'properties', 'additionalProperties', 'required', 'nullable']);
function strip(node: unknown, inProperties = false): unknown {
  if (Array.isArray(node)) return node.map((n) => strip(n));
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (inProperties) out[k] = strip(v); // keys here are property names, not keywords
    else if (GEMINI_KEYS.has(k)) out[k] = k === 'properties' ? strip(v, true) : k === 'enum' || k === 'required' ? v : strip(v);
  }
  return out;
}
export const toGeminiSchema = (s: z.ZodType) => strip(toJsonSchema(s));

const getAt = (root: unknown, path: PropertyKey[]) => path.reduce<unknown>((n, k) => (n as Record<PropertyKey, unknown> | undefined)?.[k], root);
function setAt(root: unknown, path: PropertyKey[], value: unknown) {
  const parent = getAt(root, path.slice(0, -1)) as Record<PropertyKey, unknown> | undefined;
  if (parent && path.length) parent[path[path.length - 1]] = value;
}

/**
 * Parse model text as JSON and validate. Tolerates code fences, and repairs the one
 * harmless failure: a string or list that ran over its length limit is trimmed, not rejected.
 */
export function parseStructured<T>(schema: z.ZodType<T>, text: string | undefined): T {
  if (!text) throw new Error('Model returned an empty response');
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  const start = cleaned.search(/[{[]/);
  if (start < 0) throw new Error('Model response contained no JSON');
  let raw: unknown;
  try { raw = JSON.parse(cleaned.slice(start)); } catch { throw new Error('Model returned malformed JSON'); }
  let out = schema.safeParse(raw);
  if (!out.success) {
    for (const issue of out.error.issues) {
      if (issue.code !== 'too_big') continue;
      const value = getAt(raw, issue.path), max = Number(issue.maximum);
      if (typeof value === 'string') setAt(raw, issue.path, value.slice(0, Math.max(1, max - 1)).replace(/\s+\S*$/, '') + '…');
      else if (Array.isArray(value)) setAt(raw, issue.path, value.slice(0, max));
    }
    out = schema.safeParse(raw);
  }
  if (!out.success) throw new Error('Model JSON failed validation: ' + out.error.issues.slice(0, 2).map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
  return out.data;
}
