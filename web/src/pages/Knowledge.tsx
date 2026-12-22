import { useCallback, useEffect, useState } from 'react';
import { pct, type KnowledgeMap } from '../../shared/types';
import { api, type ProfileView } from '../lib/api';
import { navigate, useApp } from '../lib/store';
import { ConceptDetail, KnowledgeGraph, Pathway } from '../components/KnowledgeGraph';
import { Button, Card, Chip, ErrorNote, Icon, PageHeader, Ring, SourceBadge, Spinner } from '../components/ui';

export function Knowledge({ sessionId }: { sessionId: string }) {
  const { refresh } = useApp();
  const [map, setMap] = useState<KnowledgeMap | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api.knowledgeMap(sessionId), api.profile()]).then(([m, p]) => { setMap(m); setProfile(p); setSelected((s) => s ?? m.session.currentConcept); }).catch((e) => setError(e.message));
  }, [sessionId]);
  useEffect(load, [load]);

  if (error) return <ErrorNote message={error} onRetry={load} />;
  if (!map || !profile) return <div className="flex items-center gap-3 text-muted" role="status"><Spinner />Loading your knowledge map…</div>;

  const { session, concepts, states } = map;
  const concept = concepts.find((c) => c.id === selected) ?? concepts[0];
  const state = states.find((s) => s.conceptId === concept.id)!;
  const started = states.some((s) => s.strategiesTried.length > 0);
  const links = concepts.reduce((n, c) => n + c.prerequisites.length, 0);

  async function learn(conceptId: string) {
    setBusy(true);
    try {
      if (conceptId !== session.currentConcept) { await api.next(session.id, { type: 'select_concept', conceptId }); await refresh(); }
      navigate(`/learn/${session.id}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <div className="rise">
      <PageHeader eyebrow={started ? 'Knowledge map' : 'Analysis complete'} title={session.topic}>{session.summary}</PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-[auto_1fr]">
        <Card className="flex items-center gap-5">
          <Ring value={session.mastery} size={104} label="mastery" />
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2">
            <div><dd className="num text-2xl font-semibold">{concepts.length}</dd><dt className="text-xs text-muted">Key concepts</dt></div>
            <div><dd className="num text-2xl font-semibold">{links}</dd><dt className="text-xs text-muted">Prerequisite links</dt></div>
            <div><dd className="num text-2xl font-semibold">{states.filter((s) => s.mastery >= 0.8).length}</dd><dt className="text-xs text-muted">Mastered</dt></div>
            <div><dd className="num text-2xl font-semibold">{(concepts.reduce((n, c) => n + c.difficulty, 0) / concepts.length).toFixed(1)}</dd><dt className="text-xs text-muted">Avg. difficulty /5</dt></div>
          </dl>
        </Card>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="eyebrow">How you'll learn this</div>
            {session.analysedBy === 'cached' ? <Chip><Icon name="lock" size={13} />Cached sample analysis · no model call</Chip> : <SourceBadge source={session.analysedBy} verb="Analysed by" />}
          </div>
          <div className="mt-3"><Pathway steps={profile.pathway} /></div>
          <p className="mt-3 text-sm text-muted">Predicted from your current response patterns. It will change as you answer.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" size="lg" iconRight="arrow" disabled={busy} onClick={() => learn(session.currentConcept)}>{session.completedAt ? 'Review' : started ? 'Continue learning' : 'Start learning'}</Button>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Card className="min-w-0">
          <div className="eyebrow mb-5">Concepts and prerequisites</div>
          <KnowledgeGraph topic={session.topic} concepts={concepts} states={states} currentId={session.currentConcept} selectedId={concept.id} onSelect={setSelected} />
        </Card>
        <Card key={concept.id}><ConceptDetail concept={concept} state={state} concepts={concepts} busy={busy} onLearn={() => learn(concept.id)} /></Card>
      </div>

      <Card className="mt-4">
        <div className="eyebrow mb-3">Learning objectives</div>
        <ul className="grid gap-2 sm:grid-cols-2 list-none p-0 m-0">
          {session.objectives.map((o, i) => <li key={i} className="flex gap-2.5 text-sm"><span className="num text-violet-text font-semibold">{String(i + 1).padStart(2, '0')}</span>{o}</li>)}
        </ul>
        <div className="mt-5 eyebrow mb-2">Misconceptions to watch for</div>
        <div className="flex flex-wrap gap-2">{concepts.slice(0, 6).map((c) => <Chip key={c.id} tone="amber">{c.kit.misconception}</Chip>)}</div>
        <p className="mt-4 text-xs text-muted">Session mastery {pct(session.mastery)}% is the average of the concept estimates above.</p>
      </Card>
    </div>
  );
}
