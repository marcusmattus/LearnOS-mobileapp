import { useMemo } from 'react';
import { DIMENSIONS, DIMENSION_LABEL, STRATEGY_LABEL, pct, type Concept, type KnowledgeState, type LearningProfile, type Strategy } from '../../shared/types';
import { Bar, Button, Chip, Icon, Ring, cx, toneFor } from './ui';

const W = 176, H = 76, GAP_X = 28, GAP_Y = 64;

interface Props {
  topic: string;
  concepts: Concept[];
  states: KnowledgeState[];
  currentId?: string;
  selectedId?: string | null;
  onSelect: (id: string) => void;
}

/** Layered layout: a concept sits one row below its deepest prerequisite. */
function layout(concepts: Concept[]) {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const depth = new Map<string, number>();
  const d = (c: Concept, seen = new Set<string>()): number => {
    if (depth.has(c.id)) return depth.get(c.id)!;
    if (seen.has(c.id)) return 0;
    seen.add(c.id);
    const v = c.prerequisites.length ? 1 + Math.max(...c.prerequisites.map((p) => (byId.get(p) ? d(byId.get(p)!, seen) : 0))) : 0;
    depth.set(c.id, v);
    return v;
  };
  concepts.forEach((c) => d(c));
  const rows: Concept[][] = [];
  for (const c of concepts) (rows[depth.get(c.id)!] ??= []).push(c);
  const cols = Math.max(1, ...rows.map((r) => r?.length ?? 0));
  const width = cols * W + (cols - 1) * GAP_X;
  const pos = new Map<string, { x: number; y: number }>();
  rows.forEach((row, r) => {
    const rowW = row.length * W + (row.length - 1) * GAP_X;
    row.forEach((c, i) => pos.set(c.id, { x: (width - rowW) / 2 + i * (W + GAP_X), y: (r + 1) * (H + GAP_Y) }));
  });
  return { pos, width, height: (rows.length + 1) * (H + GAP_Y) - GAP_Y, rootX: (width - W) / 2 };
}

export function KnowledgeGraph({ topic, concepts, states, currentId, selectedId, onSelect }: Props) {
  const { pos, width, height, rootX } = useMemo(() => layout(concepts), [concepts]);
  const mastery = new Map(states.map((s) => [s.conceptId, s.mastery]));
  const edges: { from: { x: number; y: number }; to: { x: number; y: number }; done: boolean; key: string }[] = [];
  for (const c of concepts) {
    const to = pos.get(c.id)!;
    if (!c.prerequisites.length) edges.push({ from: { x: rootX, y: 0 }, to, done: true, key: 'root-' + c.id });
    for (const p of c.prerequisites) if (pos.get(p)) edges.push({ from: pos.get(p)!, to, done: (mastery.get(p) ?? 0) >= 0.8, key: p + c.id });
  }
  return (
    <div className="overflow-x-auto pb-2">
      <div className="relative mx-auto" style={{ width, height }}>
        <svg width={width} height={height} className="absolute inset-0" aria-hidden>
          {edges.map((e) => {
            const x1 = e.from.x + W / 2, y1 = e.from.y + H, x2 = e.to.x + W / 2, y2 = e.to.y, my = (y1 + y2) / 2;
            return <path key={e.key} d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} fill="none" stroke={e.done ? 'var(--green)' : 'var(--line)'} strokeWidth={e.done ? 2 : 1.5} strokeDasharray={e.done ? undefined : '4 5'} opacity={e.done ? 0.7 : 1} />;
          })}
        </svg>
        <div className="absolute grid place-items-center rounded-2xl brand-gradient text-white font-semibold text-center px-3 shadow-[0_10px_30px_-10px_var(--violet)]" style={{ left: rootX, top: 0, width: W, height: H }}>
          <span className="line-clamp-2 leading-tight">{topic}</span>
        </div>
        <ul className="list-none m-0 p-0">
          {concepts.map((c, i) => {
            const p = pos.get(c.id)!, m = mastery.get(c.id) ?? 0;
            const state = m >= 0.8 ? 'Mastered' : c.id === currentId ? 'Current focus' : m > 0 ? 'In progress' : 'Not started';
            return (
              <li key={c.id}>
                <button onClick={() => onSelect(c.id)} aria-pressed={selectedId === c.id} aria-label={`${c.title}. ${state}. Mastery ${pct(m)}%.`}
                  className={cx('absolute flex flex-col justify-between rounded-2xl border bg-surface px-3 py-2.5 text-left transition hover:-translate-y-0.5 rise',
                    selectedId === c.id ? 'border-violet-text ring-2 ring-violet/40' : c.id === currentId ? 'border-amber' : m >= 0.8 ? 'border-green/60' : 'border-line')}
                  style={{ left: p.x, top: p.y, width: W, height: H, animationDelay: `${i * 60}ms` }}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold leading-tight line-clamp-2">{c.title}</span>
                    {m >= 0.8 ? <Icon name="check" size={15} className="text-green mt-0.5" /> : c.id === currentId ? <span className="mt-1 h-2 w-2 rounded-full bg-amber shrink-0" /> : null}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 rounded-full bg-surface-2 overflow-hidden"><span className={cx('block h-full rounded-full bar-fill', { green: 'bg-green', violet: 'bg-violet', amber: 'bg-amber', muted: 'bg-muted' }[toneFor(m)])} style={{ width: `${pct(m)}%` }} /></span>
                    <span className="num text-xs text-muted">{pct(m)}%</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><Icon name="check" size={13} className="text-green" />Mastered (80%+)</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber" />Current focus</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-green" />Prerequisite met</span>
        <span className="flex items-center gap-1.5"><span className="w-5 border-t border-dashed border-muted" />Prerequisite open</span>
      </div>
    </div>
  );
}

export function ConceptDetail({ concept, state, concepts, onLearn, busy }: { concept: Concept; state: KnowledgeState; concepts: Concept[]; onLearn: () => void; busy?: boolean }) {
  const title = (id: string) => concepts.find((c) => c.id === id)?.title;
  const prereq = concept.prerequisites.map(title).filter(Boolean), related = concept.related.map(title).filter(Boolean);
  return (
    <div className="rise space-y-5">
      <div className="flex items-start gap-4">
        <Ring value={state.mastery} size={84} label="mastery" />
        <div className="min-w-0">
          <div className="eyebrow">Concept · difficulty {concept.difficulty}/5</div>
          <h3 className="text-xl font-semibold mt-1">{concept.title}</h3>
          <p className="mt-1 text-sm text-muted">{concept.description}</p>
        </div>
      </div>
      <Bar label="Understanding" value={state.mastery} tone={toneFor(state.mastery)} />
      <Bar label="Confidence" value={state.confidence} tone="muted" />
      <dl className="space-y-3 text-sm">
        <div><dt className="eyebrow mb-1">Recommended next action</dt><dd>{state.recommendedAction}</dd></div>
        {prereq.length > 0 && <div><dt className="eyebrow mb-1.5">Prerequisites</dt><dd className="flex flex-wrap gap-1.5">{prereq.map((t) => <Chip key={t}>{t}</Chip>)}</dd></div>}
        {related.length > 0 && <div><dt className="eyebrow mb-1.5">Related</dt><dd className="flex flex-wrap gap-1.5">{related.map((t) => <Chip key={t}>{t}</Chip>)}</dd></div>}
        {concept.terms.length > 0 && <div><dt className="eyebrow mb-1.5">Terminology</dt><dd className="flex flex-wrap gap-1.5">{concept.terms.map((t) => <Chip key={t} tone="violet">{t}</Chip>)}</dd></div>}
        {state.misconceptions.length > 0 && <div><dt className="eyebrow !text-amber mb-1">Open misconception</dt><dd>{state.misconceptions[0]}</dd></div>}
        {state.strategiesTried.length > 0 && <div><dt className="eyebrow mb-1.5">Approaches tried</dt><dd className="flex flex-wrap gap-1.5">{state.strategiesTried.map((s, i) => <Chip key={i}>{STRATEGY_LABEL[s]}</Chip>)}</dd></div>}
        <div>
          <dt className="eyebrow mb-1.5">Evidence</dt>
          <dd>
            {state.evidence.length === 0 ? <span className="text-muted">No evidence yet. This estimate will move once you answer something.</span> : (
              <ul className="space-y-1.5 list-none p-0 m-0">
                {state.evidence.slice(-4).reverse().map((e, i) => (
                  <li key={i} className="flex gap-2 text-xs">
                    <span className={cx('num w-9 shrink-0 font-semibold', e.delta > 0 ? 'text-green' : e.delta < 0 ? 'text-amber' : 'text-muted')}>{e.delta > 0 ? '+' : e.delta < 0 ? '−' : ''}{Math.abs(Math.round(e.delta * 100))}</span>
                    <span className="text-muted">{e.note}</span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
      <Button variant="primary" className="w-full" iconRight="arrow" disabled={busy} onClick={onLearn}>{state.mastery >= 0.8 ? 'Review this concept' : 'Learn this concept'}</Button>
    </div>
  );
}

/** Response patterns as bars. `before` shows the change since a snapshot. */
export function ProfileBars({ profile, before, limit }: { profile: LearningProfile; before?: LearningProfile | null; limit?: number }) {
  const dims = [...DIMENSIONS].sort((a, b) => profile.responses[b] - profile.responses[a]).slice(0, limit ?? DIMENSIONS.length);
  return (
    <div className="space-y-3.5">
      {dims.map((d) => <Bar key={d} label={DIMENSION_LABEL[d]} value={profile.responses[d]} tone={profile.responses[d] >= 0.7 ? 'green' : 'violet'} delta={before ? profile.responses[d] - before.responses[d] : undefined} />)}
    </div>
  );
}

export function Pathway({ steps, small }: { steps: Strategy[]; small?: boolean }) {
  return (
    <ol className="flex flex-wrap items-center gap-1.5 list-none p-0 m-0">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-1.5">
          <span className={cx('rounded-lg border border-violet/40 bg-violet-soft font-semibold tracking-wide text-violet-text', small ? 'px-2 py-1 text-[0.65rem]' : 'px-2.5 py-1.5 text-xs')}>{STRATEGY_LABEL[s].toUpperCase()}</span>
          {i < steps.length - 1 && <Icon name="arrow" size={14} className="text-muted" />}
        </li>
      ))}
    </ol>
  );
}
