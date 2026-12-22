import type { Content } from '@google/genai';
import { PLANNING_TOOLS, runPlanningTool, type TurnContext } from '../../engine/tools.ts';
import { chooseTools } from './geminiClient.ts';
import { HOUSE_RULES, describeLearner } from './prompts.ts';

const SYSTEM = `${HOUSE_RULES}
You are the Adaptive Learning Agent. Each turn you decide how to teach the learner's current concept next, then call the tool that presents it.
You are given what just happened, the learner's observed response patterns, and a recommendation from the on-device policy.
You may follow that recommendation or choose differently when the evidence supports it, but only among the strategies listed as available.
Call information tools only if you need them. Finish the turn by calling exactly one presenting tool (generate_lesson, generate_visual_explanation, create_practice or create_quiz).
The "reason" you pass is shown to the learner: one honest sentence about why this step suits how they are responding right now.`;

const TRIGGER: Record<TurnContext['trigger'], string> = {
  start: 'The learner is starting or resuming this concept.',
  understood: 'The learner pressed "I understand" on an explanation. This has not been verified.',
  confused: 'The learner pressed "I\'m confused".',
  another_way: 'The learner pressed "Teach me another way". The teaching method itself must change.',
  wrong: 'The learner just answered a check incorrectly.',
  correct: 'The learner just answered a check correctly.',
  weak_answer: 'The learner\'s written answer showed gaps.',
  strong_answer: 'The learner\'s written answer was strong.',
  simpler: 'The learner asked for a simpler version.',
};

/** Gemini function calling: the model picks the tools; the engine executes them. */
export async function runAdaptiveAgent(ctx: TurnContext): Promise<void> {
  const contents: Content[] = [{
    role: 'user',
    parts: [{ text: [
      `Concept: ${ctx.concept.title} (difficulty ${ctx.concept.difficulty}/5). ${ctx.concept.description}`,
      `What just happened: ${TRIGGER[ctx.trigger]}${ctx.current ? ` The step on screen used ${ctx.current}.` : ''}`,
      ctx.focus ? `Gap identified by the last evaluation: ${ctx.focus}` : '',
      describeLearner(ctx.profile, ctx.ks),
      `Strategies available this turn: ${ctx.allowed.join(', ')}.`,
      `On-device policy recommends ${ctx.selection.strategy}: ${ctx.selection.reason}`,
    ].filter(Boolean).join('\n') }],
  }];
  const tools = Object.values(PLANNING_TOOLS).map((t) => t.declaration);

  for (let round = 0; round < 3 && !ctx.result; round++) {
    const res = await chooseTools({ task: 'Agent: tool selection', status: 'Finding the best explanation…' }, SYSTEM, contents, tools);
    if (!res.calls.length) return;
    if (res.modelContent) contents.push(res.modelContent);
    const responses = [];
    for (const call of res.calls) {
      // One presenting tool per turn; ignore any extras the model asked for.
      const output = ctx.result ? { skipped: 'A step has already been presented this turn.' } : await runPlanningTool(ctx, call.name, call.args, 'gemini');
      responses.push({ functionResponse: { name: call.name, response: { output } } });
    }
    contents.push({ role: 'user', parts: responses });
  }
}
