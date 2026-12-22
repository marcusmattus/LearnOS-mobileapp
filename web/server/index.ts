import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { createSession, demoMaterial, fetchUrlText, analyse } from './engine/ingest.ts';
import { EngineError, handleEvent, knowledgeMap, publicConcept } from './engine/learningEngine.ts';
import { newProfile } from './engine/profile.ts';
import { bestPathway } from './engine/strategies.ts';
import { buildTeacherPack } from './engine/teacher.ts';
import { DIMENSIONS, type AppState, type LearnerEvent, type SystemStatus, type User } from './model.ts';
import { geminiAvailable, geminiStatus } from './services/gemini/geminiClient.ts';
import { classifyLearnerState, gemmaStatus } from './services/gemma/index.ts';
import { repo } from './store.ts';
import { clearTrace, recentTrace, subscribe } from './trace.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '18mb' }));

// CORS is off unless origins are listed (for example the Expo app's dev server).
const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && origins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-learnos-user');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
  next();
});

// Prototype identity: the browser holds a random id. There is no login; see README.
const userId = (req: Request) => {
  const id = req.header('x-learnos-user') ?? '';
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
};
const requireUser = (req: Request): User => {
  const id = userId(req);
  const user = id ? repo.getUser(id) : null;
  if (!user) throw new EngineError('Create a learning profile first.', 401);
  return user;
};

async function systemStatus(): Promise<SystemStatus> {
  const gemma = await gemmaStatus();
  const cloud = geminiAvailable();
  return { gemini: geminiStatus(), gemma, mode: cloud ? (gemma.connected ? 'hybrid' : 'cloud-only') : gemma.connected ? 'offline-local' : 'offline-rules' };
}

// One turn at a time per session, so a double-click cannot run two agent turns against the same state.
const locks = new Map<string, Promise<unknown>>();
function serial<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(run);
  locks.set(key, next);
  void next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}

const h = (fn: (req: Request, res: Response) => Promise<unknown> | unknown) => (req: Request, res: Response, next: NextFunction) =>
  Promise.resolve().then(() => fn(req, res)).then((out) => { if (out !== undefined && !res.headersSent) res.json(out); }).catch(next);

const unit = z.number().min(0).max(1);
const Onboard = z.object({
  name: z.string().trim().max(60).default(''),
  goals: z.array(z.string().max(60)).max(7).default([]),
  responses: z.partialRecord(z.enum(DIMENSIONS), unit).default({}),
  preferredComplexity: z.number().min(1).max(5).default(3),
  confidence: unit.default(0.5),
});
const FileIn = z.object({ name: z.string().max(200), mimeType: z.string().max(100), base64: z.string() });
const MaterialIn = z.object({ text: z.string().max(200_000).optional(), topic: z.string().max(200).optional(), url: z.string().max(2000).optional(), file: FileIn.optional() });
const EventIn = z.object({
  type: z.enum(['start', 'understood', 'confused', 'another_way', 'practice', 'answer', 'teach_back', 'request_teach_back', 'simpler', 'visual', 'example', 'test_me', 'next_concept', 'select_concept']),
  stepId: z.string().max(64).optional(),
  answer: z.union([z.number().int().min(0).max(10), z.array(z.string().max(400)).max(10), z.string().max(6000)]).optional(),
  confidence: unit.optional(),
  responseMs: z.number().min(0).max(3_600_000).optional(),
  conceptId: z.string().max(64).optional(),
});
const parse = <T,>(schema: z.ZodType<T>, body: unknown): T => {
  const out = schema.safeParse(body ?? {});
  if (!out.success) throw new EngineError('That request was not understood: ' + out.error.issues[0]?.message);
  return out.data;
};

// ---- State, profile ------------------------------------------------------------

app.get('/api/state', h(async (req): Promise<AppState> => {
  const id = userId(req);
  const user = id ? repo.getUser(id) : null;
  return { user, profile: user ? repo.getProfile(user.id) : null, sessions: user ? repo.listSessions(user.id) : [], status: await systemStatus() };
}));
app.get('/api/status', h(() => systemStatus()));

app.get('/api/profile', h((req) => {
  const user = requireUser(req);
  const profile = repo.getProfile(user.id)!;
  return { user, profile, pathway: bestPathway(profile) };
}));

app.post('/api/profile/onboard', h((req) => {
  const body = parse(Onboard, req.body);
  const existing = userId(req);
  if (existing) repo.deleteUserData(existing);
  const user: User = { id: randomUUID(), name: body.name, goals: body.goals, createdAt: new Date().toISOString() };
  repo.saveUser(user);
  const profile = newProfile(user.id, body.responses, body.preferredComplexity, body.confidence);
  repo.saveProfile(profile);
  return { user, profile, pathway: bestPathway(profile) };
}));

app.post('/api/profile/update', h((req) => {
  const user = requireUser(req);
  const body = parse(z.object({ preferredComplexity: z.number().min(1).max(5).optional(), name: z.string().trim().max(60).optional() }), req.body);
  const profile = { ...repo.getProfile(user.id)!, ...(body.preferredComplexity ? { preferredComplexity: body.preferredComplexity } : {}), updatedAt: new Date().toISOString() };
  repo.saveProfile(profile);
  if (body.name !== undefined) repo.saveUser({ ...user, name: body.name });
  return { profile, pathway: bestPathway(profile) };
}));

app.delete('/api/profile', h((req) => {
  const id = userId(req);
  if (id) repo.deleteUserData(id);
  clearTrace();
  return { deleted: true };
}));

// ---- Demo ------------------------------------------------------------------------

app.post('/api/demo/start', h(async (req) => {
  const previous = userId(req);
  if (previous && repo.getUser(previous)?.isDemo) repo.deleteUserData(previous);
  clearTrace();
  const user: User = { id: randomUUID(), name: 'Demo learner', goals: ['Understand something'], createdAt: new Date().toISOString(), isDemo: true };
  repo.saveUser(user);
  const profile = newProfile(user.id, { visual: 0.91, example: 0.82, practical: 0.79, conversation: 0.72, written: 0.56, abstraction: 0.51, retrieval: 0.6, teachBack: 0.6 }, 2, 0.45);
  repo.saveProfile(profile);
  const { session } = await createSession(user, demoMaterial(), { demo: true, allowCached: true });
  return { user, profile, session };
}));

// ---- Material ----------------------------------------------------------------------

async function readMaterial(body: unknown) {
  const m = parse(MaterialIn, body);
  let text = m.text?.trim() || undefined;
  if (m.url?.trim()) text = [text, await fetchUrlText(m.url.trim())].filter(Boolean).join('\n\n');
  if (m.file && /^text\//.test(m.file.mimeType)) {
    text = [text, Buffer.from(m.file.base64, 'base64').toString('utf8')].filter(Boolean).join('\n\n');
    return { text, topic: m.topic };
  }
  return { text, topic: m.topic, file: m.file };
}

app.post('/api/material/analyze', h(async (req) => {
  const user = requireUser(req);
  const sample = req.body?.useSample === true;
  const { session, concepts } = await createSession(user, sample ? demoMaterial() : await readMaterial(req.body), { allowCached: sample });
  return { session, concepts: concepts.map(publicConcept) };
}));

// Analyse without starting a session (preview of the knowledge graph).
app.post('/api/learn/analyze', h(async (req) => {
  requireUser(req);
  const { analysis, concepts, source } = await analyse(await readMaterial(req.body));
  return { topic: analysis.topic, summary: analysis.summary, objectives: analysis.objectives, concepts: concepts.map(publicConcept), source };
}));

// ---- The learning loop ---------------------------------------------------------------

const turn = (req: Request, event: LearnerEvent) => {
  const user = requireUser(req);
  const sessionId = String(req.body?.sessionId ?? '');
  return serial(sessionId, () => handleEvent(sessionId, user.id, event));
};
app.post('/api/learn/start', h((req) => turn(req, { type: 'start' })));
app.post('/api/learn/next', h((req) => turn(req, parse(EventIn, req.body?.event))));
app.post('/api/learn/evaluate', h((req) => turn(req, { ...parse(EventIn.omit({ type: true }), req.body), type: 'answer' })));
app.post('/api/learn/teach-back', h((req) => turn(req, { type: 'teach_back', stepId: String(req.body?.stepId ?? ''), answer: String(req.body?.text ?? '').slice(0, 6000) })));

app.get('/api/knowledge-map', h((req) => knowledgeMap(String(req.query.sessionId ?? ''), requireUser(req).id)));

app.get('/api/progress', h((req) => {
  const user = requireUser(req);
  return { events: repo.listEvents(user.id).slice(-200), sessions: repo.listSessions(user.id) };
}));

// ---- Teacher mode ------------------------------------------------------------------------

app.post('/api/teacher/generate', h(async (req) => {
  const options = parse(z.object({ subject: z.string().max(80), age: z.string().max(20), level: z.string().max(40), difficulty: z.string().max(40), objective: z.string().max(300) }).partial(), req.body?.options);
  const useSample = req.body?.useSample === true;
  return buildTeacherPack(useSample ? demoMaterial() : await readMaterial(req.body?.material), options, useSample);
}));

// ---- Local intelligence, exposed for other clients (the Expo app) ------------------------

app.get('/api/local/status', h(() => gemmaStatus()));
app.post('/api/local/classify', h(async (req) => {
  const signals = parse(z.object({
    event: z.string().max(40), lastScore: unit.optional(), mastery: unit, confidence: unit,
    wrongStreak: z.number().int().min(0).max(50).default(0), switches: z.number().int().min(0).max(50).default(0),
    responseMs: z.number().min(0).optional(), answerKind: z.string().max(20).optional(),
  }), req.body);
  const out = await classifyLearnerState(signals);
  return { ...out.data, source: out.source };
}));

// ---- Observability ---------------------------------------------------------------------------

app.get('/api/trace', h(() => recentTrace()));
app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  const off = subscribe((e) => res.write(`data: ${JSON.stringify(e)}\n\n`));
  const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
  req.on('close', () => { off(); clearInterval(ping); });
});

// ---- Static client (production) -------------------------------------------------------------------

const dist = resolve('dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(resolve(dist, 'index.html')));
}

app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found' }); });

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const e = err as { statusCode?: number; status?: number; type?: string; message?: string };
  if (err instanceof EngineError) { res.status(err.statusCode).json({ error: err.message }); return; }
  if (e.type === 'entity.too.large') { res.status(413).json({ error: 'That file is too large. Try a shorter extract (12 MB limit).' }); return; }
  if (e.type === 'entity.parse.failed') { res.status(400).json({ error: 'That request was not valid JSON.' }); return; }
  console.error('[learnos]', err);
  res.status(500).json({ error: 'Something went wrong on our side. Your progress is saved; please try again.' });
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, async () => {
  const s = await systemStatus();
  console.log(`LearnOS API on http://localhost:${port}`);
  console.log(`  Gemini (cloud): ${s.gemini.configured ? s.gemini.model : 'not configured: set GEMINI_API_KEY'}`);
  console.log(`  Gemma  (local): ${s.gemma.detail}`);
});
