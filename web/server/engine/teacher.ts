import type { Dimension, LearningProfile, Strategy, TeacherPack } from '../model.ts';
import type { Material } from '../services/gemini/contentAnalyzer.ts';
import { geminiAvailable } from '../services/gemini/geminiClient.ts';
import { generateTeacherPack, type TeacherOptions } from '../services/gemini/teacherPack.ts';
import { analyse } from './ingest.ts';
import { lessonFromKit } from './kitLessons.ts';
import { publicConcept } from './learningEngine.ts';
import { newProfile, observe } from './profile.ts';
import { selectStrategy } from './strategies.ts';

const PERSONAS: { learner: string; description: string; seed: Partial<Record<Dimension, number>>; complexity: number }[] = [
  { learner: 'Learner A', description: 'Currently responds best to precise written explanation and abstraction.', seed: { written: 0.9, abstraction: 0.85, visual: 0.45, example: 0.5, practical: 0.6, conversation: 0.4 }, complexity: 4 },
  { learner: 'Learner B', description: 'Currently responds best to pictures, analogies and hands-on examples.', seed: { visual: 0.92, example: 0.84, practical: 0.8, written: 0.4, abstraction: 0.35, conversation: 0.55 }, complexity: 2 },
  { learner: 'Learner C', description: 'Currently responds best to dialogue, questions and explaining aloud.', seed: { conversation: 0.9, teachBack: 0.85, retrieval: 0.7, visual: 0.5, written: 0.5, practical: 0.55 }, complexity: 3 },
];

/** The same content, three learners: run the real adaptation policy for each and show the pathway it produces. */
function pathwayFor(profile: LearningProfile, conceptId: string): Strategy[] {
  let p = profile;
  let ks = { userId: 'preview', conceptId, mastery: 0.1, confidence: 0.5, misconceptions: [], evidence: [], strategiesTried: [] as Strategy[] };
  const path: Strategy[] = [];
  const triggers = ['start', 'understood', 'correct'] as const;
  const mastery = [0.1, 0.3, 0.6];
  triggers.forEach((trigger, i) => {
    ks = { ...ks, mastery: mastery[i] };
    const s = selectStrategy({ profile: p, ks, trigger, current: path.at(-1) }).strategy;
    path.push(s); ks = { ...ks, strategiesTried: [...ks.strategiesTried, s] }; p = observe(p, s, 0.8);
  });
  return path;
}

export async function buildTeacherPack(material: Material, options: TeacherOptions, useSample: boolean): Promise<TeacherPack> {
  const { analysis, concepts, source } = await analyse({ ...material, level: [options.age && `age ${options.age}`, options.level, options.difficulty].filter(Boolean).join(', ') || undefined }, { allowCached: useSample });
  let pack: { title: string; objectives: string[]; lesson: string; activities: string[]; practice: string[]; teachBack: string } | null = null;
  let packSource = source;
  if (geminiAvailable()) { try { pack = await generateTeacherPack(analysis.topic, analysis.summary, concepts, options); packSource = 'gemini'; } catch { /* fall back below */ } }
  pack ??= {
    title: analysis.topic, objectives: analysis.objectives,
    lesson: [analysis.summary, ...concepts.map((c) => `${c.title}. ${c.kit.simple}`)].join('\n\n'),
    activities: concepts.slice(0, 3).map((c) => `Sequencing activity on ${c.title}: learners order these steps: ${c.kit.steps.join(' / ')}`),
    practice: concepts.slice(0, 3).map((c) => `Apply ${c.title}: ${c.kit.example}`),
    teachBack: `In pairs, explain ${concepts[0].title.toLowerCase()} to your partner as if they had never heard of it.`,
  };
  const first = concepts[0];
  return {
    ...pack, source: packSource, concepts: concepts.map(publicConcept),
    quiz: concepts.slice(0, 5).map((c) => ({ prompt: c.kit.quiz.prompt, options: c.kit.quiz.options, correctIndex: c.kit.quiz.correctIndex })),
    previews: PERSONAS.map((persona) => {
      const pathway = pathwayFor(newProfile('preview', persona.seed, persona.complexity), first.id);
      return { learner: persona.learner, description: persona.description, pathway, opening: lessonFromKit(first, pathway[0]).blocks };
    }),
  };
}
