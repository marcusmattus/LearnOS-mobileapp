import { randomUUID } from 'node:crypto';
import type { Concept } from '../../model.ts';
import type { Analysis } from '../schemas.ts';

/**
 * Turns a validated analysis into the knowledge graph: stable ids, title
 * references resolved to ids, dangling and cyclic prerequisite edges removed,
 * and concepts sorted so prerequisites always come first.
 */
export function buildKnowledgeGraph(analysis: Analysis): Concept[] {
  const key = (t: string) => t.trim().toLowerCase();
  const ids = new Map<string, string>(analysis.concepts.map((c) => [key(c.title), randomUUID()]));
  const resolve = (titles: string[], self: string) =>
    [...new Set(titles.map((t) => ids.get(key(t))).filter((id): id is string => !!id && id !== self))];

  const concepts: Concept[] = analysis.concepts.map((c) => {
    const id = ids.get(key(c.title))!;
    const kit = { ...c.kit, quiz: { ...c.kit.quiz, correctIndex: Math.min(c.kit.quiz.correctIndex, c.kit.quiz.options.length - 1) } };
    return {
      id, title: c.title, description: c.description, difficulty: c.difficulty,
      prerequisites: resolve(c.prerequisites, id), related: resolve(c.related, id),
      parentId: c.parent ? ids.get(key(c.parent)) : undefined, terms: c.terms, kit,
    };
  });

  // Topological sort; an edge that would close a cycle is dropped.
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const done = new Set<string>(), visiting = new Set<string>(), sorted: Concept[] = [];
  const visit = (c: Concept) => {
    if (done.has(c.id)) return;
    visiting.add(c.id);
    c.prerequisites = c.prerequisites.filter((p) => !visiting.has(p));
    for (const p of c.prerequisites) visit(byId.get(p)!);
    visiting.delete(c.id); done.add(c.id); sorted.push(c);
  };
  concepts.forEach(visit);
  return sorted;
}
