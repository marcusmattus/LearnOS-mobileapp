import { useState } from 'react';
import type { TeacherPack } from '../../shared/types';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { KnowledgeGraph, Pathway } from '../components/KnowledgeGraph';
import { Blocks } from '../components/Lesson';
import { LiveActivity } from '../components/Shell';
import { Button, Card, ErrorNote, PageHeader, SourceBadge } from '../components/ui';
import { MaterialForm, materialReady, toMaterial, type MaterialFormValue } from './Material';

const FIELDS: { key: string; label: string; options: string[] }[] = [
  { key: 'age', label: 'Age', options: ['', '7-10', '11-13', '14-16', '16-18', 'Adult'] },
  { key: 'level', label: 'Level', options: ['', 'Beginner', 'Intermediate', 'Advanced'] },
  { key: 'difficulty', label: 'Difficulty', options: ['', 'Gentle', 'Standard', 'Stretching'] },
];

export function Teacher() {
  const { state, markActivity } = useApp();
  const [form, setForm] = useState<MaterialFormValue>({ tab: 'topic', topic: '', text: '', url: '', file: null });
  const [options, setOptions] = useState<Record<string, string>>({ subject: '', age: '', level: '', difficulty: '', objective: '' });
  const [pack, setPack] = useState<TeacherPack | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const cloud = state?.status.gemini.configured;

  async function run(useSample: boolean) {
    setBusy(true); setError(null); setPack(null); markActivity();
    try { setPack(await api.teacher({ options, useSample, material: useSample ? undefined : await toMaterial(form) })); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const set = (k: string, v: string) => setOptions({ ...options, [k]: v });
  const input = 'mt-1.5 w-full rounded-xl border border-line bg-surface p-2.5 outline-none focus:border-violet-text';

  return (
    <div className="rise">
      <PageHeader eyebrow="Teacher mode · prototype" title="One lesson, taught the way each learner needs">
        Upload your content. LearnOS drafts the lesson pack and shows how the same material would open for learners who are currently responding to different approaches.
      </PageHeader>

      <Card>
        <MaterialForm value={form} onChange={(p) => setForm({ ...form, ...p })} />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm"><span className="text-muted">Subject</span><input className={input} value={options.subject} maxLength={80} onChange={(e) => set('subject', e.target.value)} /></label>
          {FIELDS.map((f) => (
            <label key={f.key} className="text-sm"><span className="text-muted">{f.label}</span>
              <select className={input} value={options[f.key]} onChange={(e) => set(f.key, e.target.value)}>{f.options.map((o) => <option key={o} value={o}>{o || 'Any'}</option>)}</select>
            </label>
          ))}
          <label className="text-sm sm:col-span-2 lg:col-span-4"><span className="text-muted">Learning objective</span><input className={input} value={options.objective} maxLength={300} placeholder="By the end, learners can…" onChange={(e) => set('objective', e.target.value)} /></label>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" disabled={busy || !cloud || !materialReady(form)} onClick={() => run(false)}>Generate lesson pack</Button>
          <Button size="lg" disabled={busy} onClick={() => run(true)}>Try with the blockchain sample</Button>
        </div>
        {!cloud && <p className="mt-4 rounded-xl bg-amber-soft p-3 text-sm text-amber">Generating from your own content needs a Gemini key. The sample works offline.</p>}
        {error && <div className="mt-4"><ErrorNote message={error} /></div>}
      </Card>

      {busy && <LiveActivity title="Building the lesson pack…" fallback={['Understanding the material…']} />}

      {pack && (
        <div className="mt-6 space-y-4 rise">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-semibold">{pack.title}</h2><SourceBadge source={pack.source} verb="Drafted by" /></div>
            <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_20rem]">
              <div>
                <div className="eyebrow mb-2">Lesson</div>
                <div className="space-y-3 max-w-[65ch]">{pack.lesson.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
              </div>
              <div>
                <div className="eyebrow mb-2">Learning objectives</div>
                <ol className="space-y-2 list-decimal pl-5 text-sm">{pack.objectives.map((o, i) => <li key={i}>{o}</li>)}</ol>
              </div>
            </div>
          </Card>

          <Card>
            <div className="eyebrow mb-2">How different learners will experience this lesson</div>
            <p className="text-sm text-muted max-w-2xl">Three example response profiles run through the same adaptation policy the learner app uses. Same content, different opening and pathway. These are illustrations, not categories of student.</p>
            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              {pack.previews.map((p) => (
                <div key={p.learner} className="rounded-2xl border border-line bg-surface-2 p-4">
                  <div className="font-semibold">{p.learner}</div>
                  <p className="mt-1 text-xs text-muted">{p.description}</p>
                  <div className="mt-3"><Pathway steps={p.pathway} small /></div>
                  <div className="mt-4 border-t border-line pt-4"><div className="eyebrow mb-2">Opens with</div><Blocks blocks={p.opening} compact /></div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="min-w-0">
            <div className="eyebrow mb-5">Knowledge graph</div>
            <KnowledgeGraph topic={pack.title} concepts={pack.concepts} states={[]} selectedId={selected} onSelect={setSelected} />
            {selected && <p className="mt-4 text-sm text-muted">{pack.concepts.find((c) => c.id === selected)?.description}</p>}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="eyebrow mb-3">Activities</div>
              <ul className="space-y-2.5 list-disc pl-5 text-sm">{pack.activities.map((a, i) => <li key={i}>{a}</li>)}</ul>
              <div className="eyebrow mb-3 mt-6">Practice</div>
              <ul className="space-y-2.5 list-disc pl-5 text-sm">{pack.practice.map((a, i) => <li key={i}>{a}</li>)}</ul>
              <div className="eyebrow mb-2 mt-6">Teach-back activity</div>
              <p className="text-sm">{pack.teachBack}</p>
            </Card>
            <Card>
              <div className="eyebrow mb-3">Quiz (answer key shown)</div>
              <ol className="space-y-4 list-decimal pl-5 text-sm">
                {pack.quiz.map((q, i) => (
                  <li key={i}><div className="font-medium">{q.prompt}</div>
                    <ul className="mt-1.5 space-y-1 list-none p-0">{q.options.map((o, j) => <li key={j} className={j === q.correctIndex ? 'text-green font-medium' : 'text-muted'}>{j === q.correctIndex ? '✓ ' : '· '}{o}</li>)}</ul>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
