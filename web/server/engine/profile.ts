import type { Dimension, KnowledgeState, LearningProfile, Strategy } from '../model.ts';
import { DIMENSIONS } from '../model.ts';
import { SPEC } from './strategies.ts';

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));

export function newProfile(userId: string, seed: Partial<Record<Dimension, number>> = {}, complexity = 3, confidence = 0.5): LearningProfile {
  const responses = Object.fromEntries(DIMENSIONS.map((d) => [d, clamp(seed[d] ?? 0.5)])) as Record<Dimension, number>;
  return { userId, responses, preferredComplexity: clamp(complexity, 1, 5), confidence: clamp(confidence), strategyStats: {}, observations: 0, updatedAt: new Date().toISOString() };
}

/**
 * Fold one observed outcome (0 = did not work, 1 = worked) into the profile.
 * An exponential moving average: recent evidence counts more, and no single
 * interaction can swing an estimate far. This is why the profile is dynamic.
 */
export function observe(profile: LearningProfile, strategy: Strategy, outcome: number, weight = 1): LearningProfile {
  const o = clamp(outcome);
  const alpha = 0.2 * weight;
  const dim = SPEC[strategy].dimension;
  const stat = profile.strategyStats[strategy] ?? { tries: 0, effectiveness: 0.5 };
  const tries = stat.tries + 1;
  return {
    ...profile,
    responses: { ...profile.responses, [dim]: clamp(profile.responses[dim] + alpha * (o - profile.responses[dim])) },
    strategyStats: { ...profile.strategyStats, [strategy]: { tries, effectiveness: stat.effectiveness + (o - stat.effectiveness) / Math.min(tries, 5) } },
    observations: profile.observations + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function observeConfidence(profile: LearningProfile, confidence: number): LearningProfile {
  return { ...profile, confidence: clamp(profile.confidence + 0.3 * (clamp(confidence) - profile.confidence)), updatedAt: new Date().toISOString() };
}

export type EvidenceKind = 'mcq' | 'order' | 'free' | 'teach_back' | 'self_report';

/** Mastery estimate update. Demonstrated understanding moves it a lot; self-report barely at all. */
export function nextMastery(m: number, kind: EvidenceKind, score: number): number {
  const s = clamp(score);
  switch (kind) {
    case 'mcq': return clamp(s >= 0.5 ? m + 0.18 * (1 - m) + 0.04 : m - 0.05);
    case 'order': return clamp(s >= 0.99 ? m + 0.2 * (1 - m) + 0.05 : m + (s - 0.5) * 0.08);
    case 'free': return clamp(s > m ? 0.5 * m + 0.5 * s : 0.85 * m + 0.15 * s);
    case 'teach_back': return clamp(s > m ? 0.2 * m + 0.8 * s : 0.8 * m + 0.2 * s);
    case 'self_report': return clamp(m + (s - 0.5) * 0.06);
  }
}

export function addEvidence(ks: KnowledgeState, kind: string, note: string, to: number): KnowledgeState {
  const delta = Math.round((to - ks.mastery) * 100) / 100;
  return {
    ...ks, mastery: to, lastReviewed: new Date().toISOString(),
    evidence: [...ks.evidence, { at: new Date().toISOString(), kind, note, delta }].slice(-12),
  };
}
