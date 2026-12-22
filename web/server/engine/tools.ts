import type { FunctionDeclaration } from '@google/genai';
import type { Block, Concept, Interaction, KnowledgeState, LearningProfile, LearningSession, Source, Strategy, User } from '../model.ts';
import { STRATEGIES } from '../model.ts';
import { generateLesson } from '../services/gemini/lessonGenerator.ts';
import { generateLessonLocally } from '../services/gemma/index.ts';
import type { LessonOut } from '../services/schemas.ts';
import { trace } from '../trace.ts';
import { lessonFromKit, type Lesson } from './kitLessons.ts';
import { SPEC, bestPathway, selectStrategy, type SelectInput, type Selection } from './strategies.ts';

/** Everything one agent turn can see and change. */
export interface TurnContext {
  user: User;
  session: LearningSession;
  profile: LearningProfile;
  concept: Concept;
  ks: KnowledgeState;
  concepts: Concept[];
  states: Map<string, KnowledgeState>;
  trigger: SelectInput['trigger'];
  current?: Strategy;
  hint?: Strategy;
  focus?: string;
  /** Strategies the agent may use this turn. Set by the local policy from what just happened. */
  allowed: Strategy[];
  selection: Selection;
  online: boolean;
  avoid: string[];
  result?: { lesson: Lesson; strategy: Strategy; reason: string; source: Source };
}

const isStrategy = (s: unknown): s is Strategy => typeof s === 'string' && (STRATEGIES as readonly string[]).includes(s);
const clean = (blocks: Block[]) => blocks.filter((b) =>
  b.type === 'diagram' ? (b.nodes?.length ?? 0) >= 2
  : b.type === 'compare' ? !!b.left && !!b.right
  : b.type === 'steps' || b.type === 'keypoints' ? (b.items?.length ?? 0) >= 1
  : !!b.text?.trim());

/** Check a model-written lesson actually has the shape its strategy requires. Returns null if not. */
export function coerceLesson(strategy: Strategy, out: LessonOut, concept: Concept): Lesson | null {
  const spec = SPEC[strategy];
  const blocks = clean(out.blocks as Block[]);
  if (strategy === 'VISUAL_EXPLANATION' && !blocks.some((b) => b.type === 'diagram')) return null;
  if (strategy === 'COMPARISON' && !blocks.some((b) => b.type === 'compare')) return null;
  if (spec.interaction === 'none') return blocks.length ? { title: out.title, blocks } : null;
  const i = out.interaction;
  if (!i || i.type !== spec.interaction) return null;
  const interaction: Interaction = { ...i };
  if (i.type === 'mcq') {
    if (!i.options || i.options.length < 2 || i.correctIndex === undefined || i.correctIndex >= i.options.length) return null;
  } else if (i.type === 'order') {
    if (!i.items || i.items.length < 3 || new Set(i.items).size !== i.items.length) return null;
  } else if (!i.keyIdeas?.length) {
    interaction.keyIdeas = concept.kit.keyIdeas;
  }
  return { title: out.title, blocks, interaction };
}

async function produce(ctx: TurnContext, strategy: Strategy, reason: string, focus?: string) {
  if (!ctx.allowed.includes(strategy)) {
    return { error: `${strategy} is not available this turn.`, allowed: ctx.allowed };
  }
  const req = { concept: ctx.concept, strategy, profile: ctx.profile, ks: ctx.ks, focus: focus ?? ctx.focus, avoid: ctx.avoid };
  let lesson: Lesson | null = null;
  let source: Source = 'cached';
  if (ctx.online) {
    try {
      lesson = coerceLesson(strategy, await generateLesson(req), ctx.concept);
      if (lesson) source = 'gemini';
      else trace({ status: 'Lesson did not match its strategy; using the stored kit', route: 'engine', model: 'engine', task: 'Output validation', ok: false, error: 'shape mismatch' });
    } catch { /* traced by the client; fall through */ }
  }
  if (!lesson && !ctx.online) {
    const local = await generateLessonLocally(ctx.concept, strategy, ctx.profile, ctx.ks, req.focus);
    if (local) { lesson = coerceLesson(strategy, local, ctx.concept); if (lesson) source = 'gemma'; }
  }
  if (!lesson) {
    lesson = lessonFromKit(ctx.concept, strategy);
    trace({ status: 'Using the teaching kit stored with this concept', route: 'local', model: 'stored teaching kit', task: `Lesson from kit (${strategy})`, latencyMs: 0, strategy });
  }
  ctx.result = { lesson, strategy, reason: reason || ctx.selection.reason, source };
  return { ok: true, presented: strategy, title: lesson.title };
}

type Exec = (ctx: TurnContext, args: Record<string, unknown>) => Promise<unknown> | unknown;
interface Tool { declaration: FunctionDeclaration; run: Exec }

const reasonArg = { reason: { type: 'string', description: 'One sentence, said to the learner, on why this is the right next step for them.' } };
const focusArg = { focus: { type: 'string', description: 'Optional: the specific gap this step should close.' } };
const strategyArg = (list: readonly Strategy[]) => ({ strategy: { type: 'string', enum: [...list] } });

/** Tools the Adaptive Learning Agent chooses between when planning the next step. */
export const PLANNING_TOOLS: Record<string, Tool> = {
  get_learning_profile: {
    declaration: { name: 'get_learning_profile', description: 'Read the learner\'s observed response patterns, per-strategy effectiveness so far, and current best pathway.', parametersJsonSchema: { type: 'object', properties: {} } },
    run: (ctx) => ({ responses: ctx.profile.responses, preferredComplexity: ctx.profile.preferredComplexity, strategyStats: ctx.profile.strategyStats, bestPathway: bestPathway(ctx.profile) }),
  },
  select_learning_strategy: {
    declaration: { name: 'select_learning_strategy', description: 'Ask the local adaptation policy to rank the strategies available this turn for this learner.', parametersJsonSchema: { type: 'object', properties: {} } },
    run: (ctx) => ({ recommended: ctx.selection.strategy, reason: ctx.selection.reason, ranked: ctx.selection.ranked }),
  },
  recommend_next_concept: {
    declaration: { name: 'recommend_next_concept', description: 'Find which concept the learner should study after the current one, respecting prerequisites.', parametersJsonSchema: { type: 'object', properties: {} } },
    run: (ctx) => { const n = recommendNextConcept(ctx.concepts, ctx.states, ctx.concept.id); return n ? { next: n.title, difficulty: n.difficulty } : { next: null, note: 'Every concept is at mastery.' }; },
  },
  generate_lesson: {
    declaration: { name: 'generate_lesson', description: 'Present an explanation of the current concept using one explanation strategy.',
      parametersJsonSchema: { type: 'object', properties: { ...strategyArg(['SIMPLE_EXPLANATION', 'REAL_WORLD_ANALOGY', 'STEP_BY_STEP', 'COMPARISON', 'RECAP', 'TEACH_BACK']), ...reasonArg, ...focusArg }, required: ['strategy', 'reason'] } },
    run: (ctx, a) => isStrategy(a.strategy) ? produce(ctx, a.strategy, String(a.reason ?? ''), a.focus as string | undefined) : { error: 'Unknown strategy' },
  },
  generate_visual_explanation: {
    declaration: { name: 'generate_visual_explanation', description: 'Present the current concept as a diagram with a short walkthrough.',
      parametersJsonSchema: { type: 'object', properties: { ...reasonArg, ...focusArg }, required: ['reason'] } },
    run: (ctx, a) => produce(ctx, 'VISUAL_EXPLANATION', String(a.reason ?? ''), a.focus as string | undefined),
  },
  create_practice: {
    declaration: { name: 'create_practice', description: 'Give the learner something to do: an interactive ordering example, a guided question, an applied practice task, or a harder challenge.',
      parametersJsonSchema: { type: 'object', properties: { ...strategyArg(['INTERACTIVE_EXAMPLE', 'QUESTIONING', 'PRACTICE', 'CHALLENGE']), ...reasonArg, ...focusArg }, required: ['strategy', 'reason'] } },
    run: (ctx, a) => isStrategy(a.strategy) ? produce(ctx, a.strategy, String(a.reason ?? ''), a.focus as string | undefined) : { error: 'Unknown strategy' },
  },
  create_quiz: {
    declaration: { name: 'create_quiz', description: 'Check understanding with one multiple-choice question.',
      parametersJsonSchema: { type: 'object', properties: { ...reasonArg, ...focusArg }, required: ['reason'] } },
    run: (ctx, a) => produce(ctx, 'QUIZ', String(a.reason ?? ''), a.focus as string | undefined),
  },
};

/** Which planning tool presents a given strategy. Used by the local planner. */
export function toolFor(strategy: Strategy): string {
  if (strategy === 'VISUAL_EXPLANATION') return 'generate_visual_explanation';
  if (strategy === 'QUIZ') return 'create_quiz';
  if (['INTERACTIVE_EXAMPLE', 'QUESTIONING', 'PRACTICE', 'CHALLENGE'].includes(strategy)) return 'create_practice';
  return 'generate_lesson';
}

export async function runPlanningTool(ctx: TurnContext, name: string, args: Record<string, unknown>, by: 'gemini' | 'local'): Promise<unknown> {
  const tool = PLANNING_TOOLS[name];
  if (!tool) return { error: `Unknown tool ${name}` };
  const out = await tool.run(ctx, args);
  const failed = typeof out === 'object' && out !== null && 'error' in out;
  trace({
    status: TOOL_STATUS[name] ?? 'Working…', route: 'engine', model: by === 'gemini' ? 'agent (tool chosen by Gemini)' : 'agent (tool chosen by local policy)',
    task: `tool: ${name}`, tool: name, strategy: ctx.result?.strategy, reason: typeof args.reason === 'string' ? args.reason : undefined,
    ok: !failed, error: failed ? String((out as { error: unknown }).error) : undefined,
  });
  return out;
}

export const TOOL_STATUS: Record<string, string> = {
  get_learning_profile: 'Analysing your learning profile…',
  select_learning_strategy: 'Finding the best explanation…',
  recommend_next_concept: 'Mapping what comes next…',
  generate_lesson: 'Adapting your lesson…',
  generate_visual_explanation: 'Adapting your lesson…',
  create_practice: 'Preparing practice…',
  create_quiz: 'Preparing a quick check…',
  analyze_learning_material: 'Understanding the material…',
  extract_knowledge_graph: 'Mapping concepts…',
  update_learning_profile: 'Updating your learning profile…',
  evaluate_answer: 'Testing your understanding…',
  evaluate_teach_back: 'Testing your understanding…',
  detect_misconception: 'Working out what caused the mix-up…',
  update_mastery: 'Updating mastery…',
};

/** Records a tool the engine ran itself during ingest or the measure phase. */
export const engineTool = (name: string, extra: Partial<Parameters<typeof trace>[0]> = {}) =>
  trace({ status: TOOL_STATUS[name] ?? 'Working…', route: 'engine', model: 'engine', task: `tool: ${name}`, tool: name, ...extra });

export const MASTERED = 0.8;

export function recommendNextConcept(concepts: Concept[], states: Map<string, KnowledgeState>, currentId?: string): Concept | null {
  const m = (id: string) => states.get(id)?.mastery ?? 0;
  const open = concepts.filter((c) => c.id !== currentId && m(c.id) < MASTERED);
  // Prefer concepts whose prerequisites are in place; among those, keep the material's order.
  return open.find((c) => c.prerequisites.every((p) => m(p) >= 0.5 || p === currentId)) ?? open[0] ?? null;
}

export function recommendedAction(ks: KnowledgeState): string {
  if (ks.mastery >= MASTERED) return 'Mastered. Revisit with a recap to keep it fresh.';
  if (ks.misconceptions.length) return 'Clear up a misconception with a different explanation.';
  if (ks.mastery >= 0.55) return 'Teach it back to confirm you can explain it.';
  if (ks.mastery >= 0.3) return 'Practise with an interactive example.';
  return ks.strategiesTried.length ? 'Try another way of explaining it.' : 'Start with a first explanation.';
}
