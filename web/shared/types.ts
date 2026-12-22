// Types shared by the server and the client. This file is the data model.

export const STRATEGIES = [
  'SIMPLE_EXPLANATION',
  'VISUAL_EXPLANATION',
  'REAL_WORLD_ANALOGY',
  'STEP_BY_STEP',
  'INTERACTIVE_EXAMPLE',
  'QUESTIONING',
  'PRACTICE',
  'QUIZ',
  'TEACH_BACK',
  'CHALLENGE',
  'COMPARISON',
  'RECAP',
] as const;
export type Strategy = (typeof STRATEGIES)[number];

export const STRATEGY_LABEL: Record<Strategy, string> = {
  SIMPLE_EXPLANATION: 'Simple explanation',
  VISUAL_EXPLANATION: 'Visual explanation',
  REAL_WORLD_ANALOGY: 'Real-world analogy',
  STEP_BY_STEP: 'Step by step',
  INTERACTIVE_EXAMPLE: 'Interactive example',
  QUESTIONING: 'Guided questions',
  PRACTICE: 'Practice',
  QUIZ: 'Quick quiz',
  TEACH_BACK: 'Teach it back',
  CHALLENGE: 'Challenge',
  COMPARISON: 'Comparison',
  RECAP: 'Recap',
};

/** Response dimensions the profile tracks. Estimates from interaction data, never a diagnosis. */
export const DIMENSIONS = [
  'visual',
  'example',
  'practical',
  'conversation',
  'written',
  'retrieval',
  'teachBack',
  'abstraction',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  visual: 'Visual explanations',
  example: 'Real-world examples',
  practical: 'Interactive practice',
  conversation: 'Conversation',
  written: 'Written explanations',
  retrieval: 'Retrieval & repetition',
  teachBack: 'Teach-back',
  abstraction: 'Abstract explanation',
};

export interface User {
  id: string;
  name: string;
  goals: string[];
  createdAt: string;
  isDemo?: boolean;
}

export interface StrategyStat {
  tries: number;
  /** Running mean outcome, 0..1. */
  effectiveness: number;
}

export interface LearningProfile {
  userId: string;
  /** Observed response per dimension, 0..1. */
  responses: Record<Dimension, number>;
  /** 1 (plain language) .. 5 (expert). */
  preferredComplexity: number;
  confidence: number;
  strategyStats: Partial<Record<Strategy, StrategyStat>>;
  /** How many interactions have informed this profile. */
  observations: number;
  updatedAt: string;
}

/** Everything needed to teach a concept without a model call (offline + failure fallback). */
export interface TeachingKit {
  simple: string;
  analogy: { title: string; text: string };
  steps: string[];
  diagram: { label: string; detail: string }[];
  example: string;
  compare: { left: { title: string; points: string[] }; right: { title: string; points: string[] } };
  keyPoints: string[];
  quiz: { prompt: string; options: string[]; correctIndex: number; explanation: string };
  /** Ideas a good teach-back mentions. */
  keyIdeas: string[];
  misconception: string;
}

export interface Concept {
  id: string;
  title: string;
  description: string;
  /** 1..5 */
  difficulty: number;
  prerequisites: string[];
  related: string[];
  parentId?: string;
  terms: string[];
  kit: TeachingKit;
}

export interface Evidence {
  at: string;
  kind: string;
  note: string;
  delta: number;
}

export interface KnowledgeState {
  userId: string;
  conceptId: string;
  mastery: number;
  confidence: number;
  misconceptions: string[];
  evidence: Evidence[];
  /** Strategies already tried on this concept, in order. */
  strategiesTried: Strategy[];
  lastReviewed?: string;
  recommendedAction?: string;
}

export type BlockType = 'paragraph' | 'steps' | 'analogy' | 'diagram' | 'compare' | 'keypoints' | 'example';

export interface Block {
  type: BlockType;
  title?: string;
  text?: string;
  items?: string[];
  nodes?: { label: string; detail: string }[];
  left?: { title: string; points: string[] };
  right?: { title: string; points: string[] };
}

export type InteractionType = 'mcq' | 'order' | 'free' | 'teach_back';

/** What the client sees. Answer keys never leave the server. */
export interface PublicInteraction {
  type: InteractionType;
  prompt: string;
  options?: string[];
  items?: string[];
}

export type Source = 'gemini' | 'gemma' | 'local-rules' | 'cached';

export interface Step {
  id: string;
  sessionId: string;
  conceptId: string;
  conceptTitle: string;
  conceptIndex: number;
  conceptCount: number;
  strategy: Strategy;
  title: string;
  blocks: Block[];
  interaction?: PublicInteraction;
  /** Why the agent chose this. */
  reason: string;
  source: Source;
  /** Shown above the lesson when this step follows an evaluation. */
  feedback?: Feedback;
  sessionComplete?: boolean;
  /** Demo Mode only: a sample answer the judge can insert with one click. */
  demoSample?: string;
}

export interface Feedback {
  correct?: boolean;
  understanding: number;
  confidence: number;
  right: string[];
  needsWork: string[];
  misconceptions: string[];
  message: string;
  masteryFrom: number;
  masteryTo: number;
  detectedBy: Source;
  /** The concept the feedback is about (the step itself may already be on the next one). */
  conceptTitle?: string;
  advanced?: boolean;
  evaluatedBy: Source;
}

export interface LearningSession {
  id: string;
  userId: string;
  topic: string;
  summary: string;
  objectives: string[];
  conceptIds: string[];
  startedAt: string;
  completedAt?: string;
  currentConcept: string;
  mastery: number;
  isDemo?: boolean;
  analysedBy: Source;
}

export type LearnerEventType =
  | 'start'
  | 'understood'
  | 'confused'
  | 'another_way'
  | 'practice'
  | 'answer'
  | 'teach_back'
  | 'request_teach_back'
  | 'simpler'
  | 'visual'
  | 'example'
  | 'test_me'
  | 'next_concept'
  | 'select_concept';

export interface LearnerEvent {
  type: LearnerEventType;
  stepId?: string;
  /** mcq: option index. order: item order. free / teach_back: text. */
  answer?: number | string[] | string;
  /** Self-reported confidence 0..1, optional. */
  confidence?: number;
  responseMs?: number;
  conceptId?: string;
}

export interface LearningEvent {
  id: string;
  userId: string;
  sessionId: string;
  eventType: string;
  strategy?: Strategy;
  result?: string;
  timestamp: string;
}

/** One row in the observability panel, also streamed live to the lesson canvas. */
export interface TraceEvent {
  id: string;
  at: string;
  /** Human-readable status line for the live activity feed. */
  status: string;
  route: 'local' | 'cloud' | 'engine';
  model: string;
  task: string;
  latencyMs?: number;
  strategy?: Strategy;
  reason?: string;
  masteryFrom?: number;
  masteryTo?: number;
  tool?: string;
  ok: boolean;
  error?: string;
}

export interface SystemStatus {
  gemini: { configured: boolean; model: string; lastOk: boolean | null; lastError?: string };
  gemma: { connected: boolean; provider: string; model: string; detail: string };
  mode: 'hybrid' | 'cloud-only' | 'offline-local' | 'offline-rules';
}

export interface AppState {
  user: User | null;
  profile: LearningProfile | null;
  sessions: LearningSession[];
  status: SystemStatus;
}

export interface KnowledgeMap {
  session: LearningSession;
  concepts: Concept[];
  states: KnowledgeState[];
}

export interface TeacherPack {
  title: string;
  objectives: string[];
  lesson: string;
  activities: string[];
  quiz: { prompt: string; options: string[]; correctIndex: number }[];
  practice: string[];
  teachBack: string;
  concepts: Concept[];
  previews: { learner: string; description: string; pathway: Strategy[]; opening: Block[] }[];
  source: Source;
}

export const pct = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100);
