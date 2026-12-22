import type { z } from 'zod';

/**
 * The seam for local model runtimes. LearnOS only ever talks to this
 * interface, so swapping Ollama for another runtime (llama.cpp server,
 * LM Studio, MediaPipe on device, a phone's on-device Gemma) is one new class
 * and a call to setLocalProvider(); nothing in the engine changes.
 */
export interface LocalModelProvider {
  /** Shown in the UI, e.g. "Ollama". */
  readonly runtime: string;
  readonly model: string;
  /** Is the runtime reachable and the model present right now? */
  health(): Promise<{ ok: boolean; detail: string }>;
  generateJson<T>(schema: z.ZodType<T>, system: string, user: string, opts?: { timeoutMs?: number }): Promise<T>;
}
