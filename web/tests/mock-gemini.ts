// A stand-in for the Gemini REST API, used ONLY by tests/integration.test.ts.
// It lets the test suite exercise the real Google GenAI SDK code path (request
// shapes, structured output, function calling, model fallback, failure handling)
// without a key or network. The application never talks to this.
import express from 'express';
import { DEMO_ANALYSIS } from '../server/demo/blockchain.ts';
import { lessonFromKit } from '../server/engine/kitLessons.ts';
import { STRATEGIES, type Strategy } from '../server/model.ts';
import { buildKnowledgeGraph } from '../server/services/gemini/knowledgeExtractor.ts';

const app = express();
app.use(express.json({ limit: '20mb' }));
const consensus = buildKnowledgeGraph(DEMO_ANALYSIS).find((c) => c.title === 'Consensus')!;
const reply = (parts: unknown[]) => ({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP', index: 0 }] });
const textOf = (content: { parts?: { text?: string }[] } | undefined) => (content?.parts ?? []).map((p) => p.text ?? '').join('\n');

app.post(/^\/v1beta\/models\/(.+):generateContent$/, (req, res) => {
  const model = req.params[0];
  if (process.env.MOCK_REJECT && model === process.env.MOCK_REJECT) {
    res.status(404).json({ error: { code: 404, message: `models/${model} is not found for API version v1beta`, status: 'NOT_FOUND' } });
    return;
  }
  const body = req.body;
  const system = textOf(body.systemInstruction);
  const user = textOf(body.contents?.[0]);

  if (body.tools) {
    if (JSON.stringify(body.contents).includes('functionResponse')) { res.json(reply([{ text: 'Done.' }])); return; }
    const allowed = (user.match(/Strategies available this turn: ([A-Z_, ]+)\./)?.[1] ?? '').split(', ') as Strategy[];
    // Deliberately pick the LAST allowed strategy, so the test can tell Gemini's choice from the local recommendation.
    const strategy = allowed.at(-1)!;
    const name = strategy === 'VISUAL_EXPLANATION' ? 'generate_visual_explanation' : strategy === 'QUIZ' ? 'create_quiz'
      : ['INTERACTIVE_EXAMPLE', 'QUESTIONING', 'PRACTICE', 'CHALLENGE'].includes(strategy) ? 'create_practice' : 'generate_lesson';
    res.json(reply([{ functionCall: { name, args: { strategy, reason: `Mock agent chose ${strategy}.` } } }]));
    return;
  }

  const props = Object.keys(body.generationConfig?.responseJsonSchema?.properties ?? {});
  let out: unknown;
  if (props.includes('concepts')) out = DEMO_ANALYSIS;
  else if (props.includes('blocks')) {
    const strategy = STRATEGIES.find((s) => system.includes(`strategy: ${s} `)) ?? 'SIMPLE_EXPLANATION';
    const lesson = lessonFromKit(consensus, strategy);
    out = { ...lesson, title: `[mock Gemini] ${lesson.title}`, blocks: lesson.blocks.length ? lesson.blocks : [{ type: 'paragraph', text: 'Quick check.' }] };
  } else if (props.includes('understanding')) {
    out = { concept: 'Consensus', understanding: 0.86, confidence: 0.7, right: ['Main purpose', 'No central authority'], needs_work: ['Dishonest nodes'], misconceptions: [], recommended_strategy: 'CHALLENGE', reason: 'Strong explanation with one gap.', message: 'That is a clear explanation.' };
  } else if (props.includes('misconception')) {
    out = { misconception: 'Treats consensus as the same thing as validating a transaction.', likely_cause: 'Both involve nodes checking things.', recommended_strategy: 'COMPARISON', reason: 'A side-by-side contrast separates the two ideas.' };
  } else {
    out = { title: 'Blockchain', objectives: ['Explain consensus', 'Explain hashing'], lesson: 'A mock lesson.', activities: ['Activity one', 'Activity two'], practice: ['Practice one', 'Practice two'], teachBack: 'Explain it to a partner.' };
  }
  res.json(reply([{ text: JSON.stringify(out) }]));
});

app.listen(Number(process.env.MOCK_PORT ?? 9099), () => console.log('mock-gemini ready'));
