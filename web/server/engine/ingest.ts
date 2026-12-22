import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Concept, LearningSession, Source, User } from '../model.ts';
import { DEMO_ANALYSIS, DEMO_DOCUMENT, DEMO_TITLE } from '../demo/blockchain.ts';
import { analyseMaterial, type Material } from '../services/gemini/contentAnalyzer.ts';
import { geminiAvailable } from '../services/gemini/geminiClient.ts';
import { buildKnowledgeGraph } from '../services/gemini/knowledgeExtractor.ts';
import type { Analysis } from '../services/schemas.ts';
import { repo } from '../store.ts';
import { status, trace } from '../trace.ts';
import { EngineError } from './learningEngine.ts';
import { addEvidence } from './profile.ts';
import { engineTool } from './tools.ts';

const ALLOWED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'text/plain', 'text/markdown']);
const MAX_FILE_BYTES = 12 * 1024 * 1024;

export function validateFile(file: Material['file']) {
  if (!file) return;
  if (!ALLOWED_MIME.has(file.mimeType)) throw new EngineError(`"${file.name}" is not a supported file. Use a PDF, an image (PNG, JPEG, WebP) or a text file.`, 415);
  if (!/^[A-Za-z0-9+/=\s]+$/.test(file.base64)) throw new EngineError(`"${file.name}" could not be read. Try exporting it again.`, 400);
  if (file.base64.length * 0.75 > MAX_FILE_BYTES) throw new EngineError(`"${file.name}" is larger than 12 MB. Try a shorter extract.`, 413);
}

const PRIVATE = [/^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^169\.254\./, /^0\./, /^::1$/, /^f[cd]/i, /^fe80/i];

/** Fetch a public web page as plain text. Refuses private and local addresses. */
export async function fetchUrlText(raw: string): Promise<string> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new EngineError('That does not look like a web address.'); }
  if (!/^https?:$/.test(url.protocol)) throw new EngineError('Only http and https links are supported.');
  try {
    const addrs = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true });
    if (addrs.some((a) => PRIVATE.some((re) => re.test(a.address)))) throw new EngineError('That address is not reachable from LearnOS.');
  } catch (e) { if (e instanceof EngineError) throw e; throw new EngineError('That web address could not be found.'); }
  let res: Response;
  try { res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'LearnOS/0.1 (+learning material reader)' } }); }
  catch { throw new EngineError('That page could not be loaded. Paste the text instead.', 502); }
  if (!res.ok) throw new EngineError(`That page answered ${res.status}. Paste the text instead.`, 502);
  const type = res.headers.get('content-type') ?? '';
  if (!/text\/|application\/xhtml/.test(type)) throw new EngineError('That link is not a readable web page. Upload the file instead.', 415);
  const html = (await res.text()).slice(0, 600_000);
  const text = html.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < 200) throw new EngineError('There was not enough readable text on that page. Paste the text instead.');
  return text;
}

export interface IngestResult { session: LearningSession; concepts: Concept[]; source: Source }

/** analyze_learning_material → extract_knowledge_graph → new session. */
export interface IngestOptions { demo?: boolean; /** Fall back to the cached sample analysis if Gemini is unavailable. */ allowCached?: boolean }

export async function analyse(material: Material, opts: IngestOptions = {}): Promise<{ analysis: Analysis; concepts: Concept[]; source: Source }> {
  validateFile(material.file);
  if (!material.file && !material.text?.trim() && !material.topic?.trim()) throw new EngineError('Add some material or tell LearnOS what you want to learn.');
  let analysis: Analysis | null = null;
  let source: Source = 'gemini';
  if (geminiAvailable()) {
    try { analysis = await analyseMaterial(material); engineTool('analyze_learning_material'); }
    catch (e) { if (!opts.allowCached) throw new EngineError(`Gemini could not analyse this material (${String((e as Error).message).slice(0, 120)}). Try again, or start from the built-in sample.`, 502); }
  }
  if (!analysis) {
    if (!opts.allowCached) throw new EngineError('Analysing new material needs Gemini. Add GEMINI_API_KEY to .env, or start from the built-in sample, which works offline.', 503);
    analysis = DEMO_ANALYSIS; source = 'cached';
    trace({ status: 'Understanding the material…', route: 'local', model: 'cached demo analysis (Gemini not available)', task: 'Content analysis', latencyMs: 0 });
  }
  status('Mapping concepts…');
  const concepts = buildKnowledgeGraph(analysis);
  engineTool('extract_knowledge_graph', { reason: `${concepts.length} concepts, ${concepts.reduce((n, c) => n + c.prerequisites.length, 0)} prerequisite links.` });
  return { analysis, concepts, source };
}

export async function createSession(user: User, material: Material, opts: IngestOptions = {}): Promise<IngestResult> {
  const { analysis, concepts, source } = await analyse(material, opts);
  repo.saveConcepts(concepts);
  let current = concepts[0];
  if (opts.demo) {
    // Demo Mode opens mid-pathway on Consensus, so the earlier concepts carry clearly-labelled seeded progress.
    const focus = concepts.find((c) => /consensus/i.test(c.title));
    if (focus) {
      current = focus;
      const seeds = [0.86, 0.81, 0.74, 0.83, 0.77];
      concepts.slice(0, concepts.indexOf(focus)).forEach((c, i) =>
        repo.saveKnowledge({ ...addEvidence(repo.getKnowledge(user.id, c.id), 'demo_seed', 'Seeded for Demo Mode, not earned in this session', seeds[i % seeds.length]), confidence: 0.75 }));
    }
  }
  const mastery = concepts.reduce((s, c) => s + repo.getKnowledge(user.id, c.id).mastery, 0) / concepts.length;
  const session: LearningSession = {
    id: randomUUID(), userId: user.id, topic: opts.allowCached ? DEMO_TITLE : analysis.topic, summary: analysis.summary, objectives: analysis.objectives,
    conceptIds: concepts.map((c) => c.id), startedAt: new Date().toISOString(), currentConcept: current.id, mastery, isDemo: opts.demo, analysedBy: source,
  };
  repo.saveSession(session);
  return { session, concepts, source };
}

export const demoMaterial = (): Material => ({ text: DEMO_DOCUMENT, topic: DEMO_TITLE });
