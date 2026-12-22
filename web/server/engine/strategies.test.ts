import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeState, Strategy } from '../model.ts';
import { nextMastery, newProfile, observe } from './profile.ts';
import { EXPLAIN, SPEC, selectStrategy } from './strategies.ts';

const ks = (over: Partial<KnowledgeState> = {}): KnowledgeState => ({ userId: 'u', conceptId: 'c', mastery: 0.1, confidence: 0.5, misconceptions: [], evidence: [], strategiesTried: [], ...over });

test('the same content opens differently for different learners', () => {
  const visual = newProfile('a', { visual: 0.9 });
  const written = newProfile('b', { written: 0.9, visual: 0.3 });
  const a = selectStrategy({ profile: visual, ks: ks(), trigger: 'start' }).strategy;
  const b = selectStrategy({ profile: written, ks: ks(), trigger: 'start' }).strategy;
  assert.equal(a, 'VISUAL_EXPLANATION');
  assert.equal(SPEC[b].dimension, 'written');
});

test('"another way" walks every approach before repeating one', () => {
  const profile = newProfile('a', { visual: 0.9, example: 0.8 });
  const tried: Strategy[] = ['SIMPLE_EXPLANATION'];
  for (let i = 0; i < EXPLAIN.length; i++) {
    const s = selectStrategy({ profile, ks: ks({ strategiesTried: tried }), trigger: 'another_way', current: tried.at(-1) }).strategy;
    assert.ok(!tried.includes(s), `${s} repeated`);
    tried.push(s);
  }
  const again = selectStrategy({ profile, ks: ks({ strategiesTried: tried }), trigger: 'another_way', current: tried.at(-1) }).strategy;
  assert.notEqual(again, tried.at(-1), 'even when exhausted, it never returns the approach on screen');
});

test('"I understand" leads to a check, not straight on', () => {
  const s = selectStrategy({ profile: newProfile('a'), ks: ks(), trigger: 'understood', current: 'SIMPLE_EXPLANATION' }).strategy;
  assert.notEqual(SPEC[s].family, 'explain');
});

test('a failed strategy lowers its dimension; a successful one raises it', () => {
  const p = newProfile('a');
  assert.ok(observe(p, 'VISUAL_EXPLANATION', 0).responses.visual < 0.5);
  assert.ok(observe(p, 'VISUAL_EXPLANATION', 1).responses.visual > 0.5);
});

test('self-report barely moves mastery; a strong teach-back moves it a lot', () => {
  assert.ok(nextMastery(0.2, 'self_report', 0.9) - 0.2 < 0.05);
  assert.ok(nextMastery(0.2, 'teach_back', 0.9) > 0.7);
  assert.ok(nextMastery(0.5, 'mcq', 0) < 0.5);
});
