import type { z } from 'zod';
import { parseStructured, toJsonSchema } from '../schemas.ts';
import type { LocalModelProvider } from './provider.ts';

/** Gemma running on this machine through Ollama's HTTP API. Learner data sent here never leaves the device. */
export class OllamaGemmaProvider implements LocalModelProvider {
  readonly runtime = 'Ollama';
  constructor(
    private baseUrl = process.env.GEMMA_BASE_URL || 'http://localhost:11434',
    readonly model = process.env.GEMMA_MODEL || 'gemma4',
  ) {}

  async health() {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(1500) });
      if (!res.ok) return { ok: false, detail: `Ollama answered ${res.status}` };
      const body = (await res.json()) as { models?: { name: string }[] };
      const names = (body.models ?? []).map((m) => m.name);
      const found = names.some((n) => n === this.model || n.startsWith(this.model + ':'));
      return found
        ? { ok: true, detail: `${this.model} loaded from Ollama at ${this.baseUrl}` }
        : { ok: false, detail: `Ollama is running but "${this.model}" is not pulled. Run: ollama pull ${this.model}` };
    } catch {
      return { ok: false, detail: `No Ollama server at ${this.baseUrl}. Run: ollama serve` };
    }
  }

  async generateJson<T>(schema: z.ZodType<T>, system: string, user: string, opts: { timeoutMs?: number } = {}): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
      body: JSON.stringify({
        model: this.model, stream: false, format: toJsonSchema(schema), options: { temperature: 0.2 },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${(await res.text()).slice(0, 160)}`);
    const body = (await res.json()) as { message?: { content?: string } };
    return parseStructured(schema, body.message?.content);
  }
}
