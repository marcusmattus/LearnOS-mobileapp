import type { Block, Concept, Interaction, Strategy } from '../model.ts';

export interface Lesson { title: string; blocks: Block[]; interaction?: Interaction }

/**
 * Builds a lesson for any strategy from the concept's stored teaching kit,
 * with no model call. Used in offline mode and whenever a model call fails,
 * so the learning loop never dead-ends.
 */
export function lessonFromKit(c: Concept, strategy: Strategy): Lesson {
  const k = c.kit;
  const p = (text: string, title?: string): Block => ({ type: 'paragraph', text, title });
  switch (strategy) {
    case 'SIMPLE_EXPLANATION':
      return { title: `${c.title}, in plain words`, blocks: [p(k.simple), p(`The one thing to hold on to: ${k.keyPoints[0].charAt(0).toLowerCase()}${k.keyPoints[0].slice(1)}.`)] };
    case 'VISUAL_EXPLANATION':
      return { title: `${c.title}, as a picture`, blocks: [{ type: 'diagram', nodes: k.diagram, title: `How ${c.title.toLowerCase()} flows` }, p(k.simple)] };
    case 'REAL_WORLD_ANALOGY':
      return { title: `${c.title} is like…`, blocks: [{ type: 'analogy', title: k.analogy.title, text: k.analogy.text }, { type: 'keypoints', title: 'What carries over', items: k.keyPoints.slice(0, 3) }] };
    case 'STEP_BY_STEP':
      return { title: `${c.title}, one step at a time`, blocks: [{ type: 'steps', items: k.steps }] };
    case 'COMPARISON':
      return { title: `${k.compare.left.title} vs ${k.compare.right.title}`, blocks: [{ type: 'compare', left: k.compare.left, right: k.compare.right }, p(`A common mix-up: ${k.misconception}`)] };
    case 'RECAP':
      return { title: `${c.title}: what to remember`, blocks: [{ type: 'keypoints', items: k.keyPoints }] };
    case 'INTERACTIVE_EXAMPLE':
      return {
        title: `Try it: ${c.title}`,
        blocks: [{ type: 'example', title: 'Scenario', text: k.example }],
        interaction: { type: 'order', prompt: 'Put what happens into the right order.', items: k.steps.slice(0, 5), explanation: k.simple },
      };
    case 'QUIZ':
      return { title: `Quick check: ${c.title}`, blocks: [], interaction: { type: 'mcq', ...k.quiz } };
    case 'QUESTIONING':
      return {
        title: `Think it through: ${c.title}`,
        blocks: [p(`People often assume this: "${k.misconception}"`)],
        interaction: { type: 'free', prompt: 'Why is that not quite right? Reason it out in a sentence or two.', keyIdeas: k.keyIdeas },
      };
    case 'PRACTICE':
      return {
        title: `Practice: ${c.title}`,
        blocks: [{ type: 'example', title: 'Scenario', text: k.example }],
        interaction: { type: 'free', prompt: `Using this scenario, explain what ${c.title.toLowerCase()} is doing and why it matters here.`, keyIdeas: k.keyIdeas },
      };
    case 'CHALLENGE':
      return {
        title: `Challenge: ${c.title}`,
        blocks: [p(`Here is a claim to test: "${k.misconception}"`)],
        interaction: { type: 'free', prompt: 'Describe a situation that shows this claim is wrong, and say what would actually happen.', keyIdeas: k.keyIdeas },
      };
    case 'TEACH_BACK':
      return {
        title: `Teach it back: ${c.title}`,
        blocks: [p('Explaining something in your own words is the best test of whether you understand it. There is no wrong way to phrase it.')],
        interaction: { type: 'teach_back', prompt: `Explain ${c.title.toLowerCase()} in your own words, as if to a friend who has never heard of it.`, keyIdeas: k.keyIdeas },
      };
  }
}
