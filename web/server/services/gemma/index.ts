import type { Concept, KnowledgeState, LearningProfile, Source, Strategy } from '../../model.ts';
import { trace } from '../../trace.ts';
import { lessonSystemPrompt, lessonUserPrompt } from '../gemini/lessonGenerator.ts';
import { HOUSE_RULES, describeConcept, fence } from '../gemini/prompts.ts';
import { EvaluationSchema, LearnerStateSchema, LessonSchema, type Evaluation, type LearnerState, type LessonOut } from '../schemas.ts';
import { OllamaGemmaProvider } from './ollamaProvider.ts';
import type { LocalModelProvider } from './provider.ts';
import { classifyByRules, evaluateByRules, type LearnerSignals } from './rules.ts';

// The local intelligence layer. Learner-state analysis runs here, on this
// machine: through Gemma when a runtime is connected, through deterministic
// rules when it is not. Every result says which one produced it.

let provider: LocalModelProvider = new OllamaGemmaProvider();
export const setLocalProvider = (p: LocalModelProvider) => { provider = p; health = null; };

let health: { ok: boolean; detail: string; at: number } | null = null;
export async function gemmaHealth(force = false) {
  if (!health || force || Date.now() - health.at > 15_000) health = { ...(await provider.health()), at: Date.now() };
  return health;
}
export async function gemmaStatus() {
  const h = await gemmaHealth();
  return { connected: h.ok, provider: provider.runtime, model: provider.model, detail: h.detail };
}

type Local<T> = { data: T; source: Extract<Source, 'gemma' | 'local-rules'> };

async function viaGemma<T>(task: string, status: string, run: (p: LocalModelProvider) => Promise<T>): Promise<T | null> {
  if (!(await gemmaHealth()).ok) return null;
  const started = Date.now();
  try {
    const data = await run(provider);
    trace({ status, route: 'local', model: `${provider.model} (${provider.runtime})`, task, latencyMs: Date.now() - started });
    return data;
  } catch (e) {
    trace({ status, route: 'local', model: `${provider.model} (${provider.runtime})`, task, latencyMs: Date.now() - started, ok: false, error: String((e as Error).message).slice(0, 160) });
    health = null;
    return null;
  }
}

const ruleTrace = (task: string, status: string, reason?: string) =>
  trace({ status, route: 'local', model: 'local rules (Gemma not connected)', task, latencyMs: 0, reason });

/** Lightweight learner-state classification. Privacy-sensitive, so it never goes to the cloud. */
export async function classifyLearnerState(s: LearnerSignals): Promise<Local<LearnerState>> {
  const viaModel = await viaGemma('Learner-state classification', 'Reading your learning signals…', (p) => p.generateJson(
    LearnerStateSchema,
    `${HOUSE_RULES}\nClassify the learner's current state from interaction signals. Be conservative: one fast correct answer is weak evidence. Set needs_cloud true only when an answer was wrong and working out why would help.`,
    `Signals: ${JSON.stringify(s)}`, { timeoutMs: 8000 },
  ));
  if (viaModel) return { data: viaModel, source: 'gemma' };
  const data = classifyByRules(s);
  ruleTrace('Learner-state classification', 'Reading your learning signals…', data.note);
  return { data, source: 'local-rules' };
}

/** Local evaluation of a free-text answer, for offline mode. */
export async function evaluateLocally(concept: Concept, prompt: string, keyIdeas: string[], answer: string): Promise<Local<Evaluation>> {
  const viaModel = await viaGemma('Answer evaluation (local)', 'Testing your understanding on this device…', (p) => p.generateJson(
    EvaluationSchema,
    `${HOUSE_RULES}\nEvaluate the learner's answer for demonstrated understanding. Judge ideas, not phrasing. "right" and "needs_work" are labels of two to five words.`,
    `${describeConcept(concept)}\n\nAsked: ${prompt}\nA strong answer covers: ${keyIdeas.join('; ')}\n\n${fence('learner_answer', answer.slice(0, 3000))}`,
    { timeoutMs: 25_000 },
  ));
  if (viaModel) return { data: viaModel, source: 'gemma' };
  const data = evaluateByRules(concept.title, keyIdeas, answer);
  ruleTrace('Answer evaluation (local)', 'Testing your understanding on this device…', data.reason);
  return { data, source: 'local-rules' };
}

/** Local lesson generation for offline mode. Returns null when no Gemma runtime is connected. */
export async function generateLessonLocally(concept: Concept, strategy: Strategy, profile: LearningProfile, ks: KnowledgeState, focus?: string): Promise<LessonOut | null> {
  return viaGemma(`Lesson generation, local (${strategy})`, 'Writing your next step on this device…', (p) =>
    p.generateJson(LessonSchema, lessonSystemPrompt(strategy), lessonUserPrompt({ concept, strategy, profile, ks, focus }), { timeoutMs: 40_000 }));
}
