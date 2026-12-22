// End-to-end test of the learning loop over HTTP, with the real Gemini SDK code
// path pointed at tests/mock-gemini.ts. Run with: npm run test:integration
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Step, TraceEvent } from '../shared/types.ts';

const API = 'http://localhost:8799/api';
let mock: ChildProcess, server: ChildProcess;
let user = '', session = '';

const boot = (file: string, env: Record<string, string>, ready: string) => new Promise<ChildProcess>((resolve, reject) => {
  const child = spawn(process.execPath, ['--import', 'tsx', file], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  child.stdout!.on('data', (d) => { if (String(d).includes(ready)) resolve(child); });
  child.on('exit', (code) => reject(new Error(`${file} exited ${code}`)));
});
const post = async <T,>(path: string, body: unknown): Promise<T> => {
  const res = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(user ? { 'x-learnos-user': user } : {}) }, body: JSON.stringify(body) });
  const data = await res.json();
  assert.ok(res.ok, `${path} → ${res.status} ${JSON.stringify(data)}`);
  return data as T;
};
const next = (type: string) => post<Step>('/learn/next', { sessionId: session, event: { type } });
const trace = async () => (await (await fetch(API + '/trace')).json()) as TraceEvent[];

before(async () => {
  mock = await boot('tests/mock-gemini.ts', { MOCK_PORT: '9098', MOCK_REJECT: 'gemini-3.7-flash' }, 'mock-gemini ready');
  server = await boot('server/index.ts', {
    PORT: '8799', GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: 'http://localhost:9098', GEMINI_MODEL: 'gemini-3.7-flash', GEMINI_FALLBACK_MODELS: 'gemini-fallback',
    GEMMA_BASE_URL: 'http://localhost:1', LEARNOS_DB: join(mkdtempSync(join(tmpdir(), 'learnos-')), 'db.json'),
  }, 'LearnOS API');
});
after(() => { mock?.kill(); server?.kill(); });

test('demo analysis goes through Gemini, falling back when the primary model id is rejected', async () => {
  const d = await post<{ user: { id: string }; session: { id: string; analysedBy: string } }>('/demo/start', {});
  user = d.user.id; session = d.session.id;
  assert.equal(d.session.analysedBy, 'gemini');
  const t = await trace();
  assert.ok(t.some((e) => e.route === 'cloud' && e.model === 'gemini-3.7-flash' && !e.ok), 'primary model failure is traced');
  assert.ok(t.some((e) => e.route === 'cloud' && e.model === 'gemini-fallback' && e.ok), 'fallback model succeeded');
});

test('first lesson is written by Gemini; answer keys never reach the client', async () => {
  const s = await post<Step>('/learn/start', { sessionId: session });
  assert.equal(s.strategy, 'SIMPLE_EXPLANATION');
  assert.equal(s.source, 'gemini');
  assert.match(s.title, /mock Gemini/);
  const quiz = await next('understood');
  assert.equal(quiz.interaction?.type, 'mcq');
  assert.ok(!('correctIndex' in quiz.interaction!), 'no answer key in the payload');
});

test('a wrong answer is detected, diagnosed by Gemini, and the agent changes strategy', async () => {
  const quiz = await post<Step>('/learn/start', { sessionId: session });
  const s = await post<Step>('/learn/evaluate', { sessionId: session, stepId: quiz.id, answer: 1, responseMs: 5000 });
  assert.equal(s.feedback?.correct, false);
  assert.match(s.feedback!.misconceptions[0], /validating a transaction/);
  assert.notEqual(s.strategy, 'SIMPLE_EXPLANATION');
  assert.match(s.reason, /Mock agent chose/, 'the strategy was chosen by Gemini function calling');
  const t = await trace();
  assert.ok(t.some((e) => e.task === 'Misconception analysis' && e.ok));
  assert.ok(t.some((e) => e.task === 'Agent: tool selection' && e.ok));
  assert.ok(t.some((e) => e.model.includes('tool chosen by Gemini')));
});

test('"teach me another way" never repeats an approach until all have been tried', async () => {
  const seen = new Set<string>([(await post<Step>('/learn/start', { sessionId: session })).strategy]);
  for (let i = 0; i < 4; i++) {
    const s = await next('another_way');
    assert.ok(!seen.has(s.strategy), `${s.strategy} was repeated`);
    seen.add(s.strategy);
  }
});

test('teach-back is evaluated by Gemini and raises mastery', async () => {
  const tb = await next('request_teach_back');
  assert.equal(tb.interaction?.type, 'teach_back');
  const s = await post<Step>('/learn/teach-back', { sessionId: session, stepId: tb.id, text: 'Consensus is how nodes agree on the next block without anyone in charge.' });
  assert.equal(s.feedback?.evaluatedBy, 'gemini');
  assert.ok(s.feedback!.masteryTo > s.feedback!.masteryFrom);
  assert.ok(s.feedback!.masteryTo >= 0.65);
  assert.equal(s.feedback?.advanced, true, 'a strong teach-back advances to the next concept');
});

test('a stale answer is rejected cleanly', async () => {
  const res = await fetch(API + '/learn/evaluate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnos-user': user }, body: JSON.stringify({ sessionId: session, stepId: 'nope', answer: 0 }) });
  assert.equal(res.status, 409);
  assert.ok((await res.json()).error);
});

test('when Gemini goes away mid-session the loop continues offline', async () => {
  mock.kill();
  await new Promise((r) => setTimeout(r, 300));
  const s = await next('another_way');
  assert.equal(s.source, 'cached');
  assert.ok(s.blocks.length > 0 || s.interaction);
  const status = await (await fetch(API + '/status')).json();
  assert.equal(status.mode, 'offline-rules');
});

test('malformed and invalid input gets a useful 4xx, not a crash', async () => {
  const bad = await fetch(API + '/learn/next', { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnos-user': user }, body: '{not json' });
  assert.equal(bad.status, 400);
  const file = await fetch(API + '/material/analyze', { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnos-user': user }, body: JSON.stringify({ file: { name: 'a.exe', mimeType: 'application/x-msdownload', base64: 'AAAA' } }) });
  assert.equal(file.status, 415);
  const empty = await fetch(API + '/material/analyze', { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnos-user': user }, body: '{}' });
  assert.equal(empty.status, 400);
});
