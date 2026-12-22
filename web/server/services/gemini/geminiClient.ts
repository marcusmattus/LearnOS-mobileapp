import { GoogleGenAI, type Content, type FunctionDeclaration, type Part } from '@google/genai';
import type { z } from 'zod';
import { trace } from '../../trace.ts';
import { parseStructured, toGeminiSchema } from '../schemas.ts';

// The only file that talks to the Gemini API. The key is read from the server
// environment and never reaches the browser.

const PRIMARY = process.env.GEMINI_MODEL || 'gemini-3.7-flash';
const FALLBACKS = (process.env.GEMINI_FALLBACK_MODELS ?? 'gemini-3-flash-preview,gemini-2.5-flash')
  .split(',').map((s) => s.trim()).filter(Boolean);
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 45_000);

let client: GoogleGenAI | null = null;
let activeModel = PRIMARY;
let lastOk: boolean | null = null;
let lastError: string | undefined;
let cooldownUntil = 0;

export const geminiConfigured = () => Boolean(process.env.GEMINI_API_KEY);
/** Configured and not in a short back-off after a failure. */
export const geminiAvailable = () => geminiConfigured() && Date.now() >= cooldownUntil;
export const geminiStatus = () => ({ configured: geminiConfigured(), model: activeModel, lastOk, lastError });

function getClient() {
  if (!geminiConfigured()) throw new Error('GEMINI_API_KEY is not set');
  // GEMINI_BASE_URL is optional: for a corporate proxy, or the mock server used by the integration test.
  const baseUrl = process.env.GEMINI_BASE_URL;
  return (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) }));
}

const isModelMissing = (e: unknown) => /not found|404|not supported|unknown model/i.test(String((e as Error)?.message ?? e));
const short = (e: unknown) => String((e as Error)?.message ?? e).replace(/\s+/g, ' ').slice(0, 200);

export interface CallMeta { task: string; status: string; timeoutMs?: number }

async function call<T>(meta: CallMeta, run: (model: string, signal: AbortSignal) => Promise<T>): Promise<T> {
  const models = [activeModel, ...[PRIMARY, ...FALLBACKS].filter((m) => m !== activeModel)];
  let err: unknown;
  for (const model of models) {
    const started = Date.now();
    const ctl = new AbortController();
    const limit = meta.timeoutMs ?? TIMEOUT_MS;
    const timer = setTimeout(() => ctl.abort(), limit);
    try {
      const out = await run(model, ctl.signal);
      activeModel = model; lastOk = true; lastError = undefined;
      trace({ task: meta.task, status: meta.status, route: 'cloud', model, latencyMs: Date.now() - started });
      return out;
    } catch (e) {
      err = ctl.signal.aborted ? new Error(`Timed out after ${limit / 1000}s`) : e;
      trace({ task: meta.task, status: meta.status, route: 'cloud', model, latencyMs: Date.now() - started, ok: false, error: short(err) });
      if (!isModelMissing(e)) break; // only walk the fallback chain when the model id itself is the problem
    } finally {
      clearTimeout(timer);
    }
  }
  lastOk = false; lastError = short(err);
  cooldownUntil = Date.now() + 20_000; // don't make the learner wait on a dead API for every step
  throw err instanceof Error ? err : new Error(String(err));
}

export type GeminiInput = string | Part[];
const toContents = (input: GeminiInput): Content[] => [{ role: 'user', parts: typeof input === 'string' ? [{ text: input }] : input }];

/** Structured output: the schema is sent to Gemini and the reply is validated against it. */
export async function generateJson<T>(meta: CallMeta, schema: z.ZodType<T>, system: string, input: GeminiInput): Promise<T> {
  return call(meta, async (model, abortSignal) => {
    const res = await getClient().models.generateContent({
      model,
      contents: toContents(input),
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        responseJsonSchema: toGeminiSchema(schema),
        temperature: 0.4,
        abortSignal,
      },
    });
    return parseStructured(schema, res.text);
  });
}

/** Function calling: Gemini picks which tools to run. Returns the calls it asked for. */
export async function chooseTools(
  meta: CallMeta, system: string, contents: Content[], tools: FunctionDeclaration[],
): Promise<{ calls: { name: string; args: Record<string, unknown> }[]; modelContent?: Content; text?: string }> {
  return call(meta, async (model, abortSignal) => {
    const res = await getClient().models.generateContent({
      model,
      contents,
      config: { systemInstruction: system, tools: [{ functionDeclarations: tools }], temperature: 0.2, abortSignal },
    });
    const calls = (res.functionCalls ?? []).filter((c) => c.name).map((c) => ({ name: c.name!, args: (c.args ?? {}) as Record<string, unknown> }));
    return { calls, modelContent: res.candidates?.[0]?.content, text: calls.length ? undefined : res.text };
  });
}
