import { useRef, useState } from 'react';
import { api, fileToInput, type MaterialInput } from '../lib/api';
import { useDictation } from '../lib/speech';
import { navigate, useApp } from '../lib/store';
import { LiveActivity } from '../components/Shell';
import { Button, Card, Chip, ErrorNote, Icon, PageHeader, cx } from '../components/ui';

const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,.md,.txt';
const MAX_MB = 12;

type Tab = 'topic' | 'text' | 'file' | 'url';
export interface MaterialFormValue { tab: Tab; topic: string; text: string; url: string; file: File | null }
const TABS: { id: Tab; label: string }[] = [{ id: 'topic', label: 'A topic' }, { id: 'text', label: 'Paste text or notes' }, { id: 'file', label: 'PDF or image' }, { id: 'url', label: 'Web link' }];

/** Shared by the learner flow and teacher mode. */
export function MaterialForm({ value, onChange, initialTopic }: { value: MaterialFormValue; onChange: (v: Partial<MaterialFormValue>) => void; initialTopic?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const voice = useDictation((t) => onChange({ topic: (value.topic ? value.topic + ' ' : '') + t }));
  const pick = (f: File | undefined) => {
    setFileError(null);
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) { setFileError(`"${f.name}" is larger than ${MAX_MB} MB. Try a shorter extract.`); return; }
    if (!/pdf|image\/(png|jpeg|webp)|text\//.test(f.type) && !/\.(md|txt)$/i.test(f.name)) { setFileError(`"${f.name}" is not a supported file. Use a PDF, PNG, JPEG, WebP or text file.`); return; }
    onChange({ file: f });
  };
  return (
    <div>
      <div role="tablist" aria-label="Kind of material" className="flex flex-wrap gap-1.5 rounded-2xl bg-surface-2 p-1.5">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={value.tab === t.id} onClick={() => onChange({ tab: t.id })}
            className={cx('flex-1 rounded-xl px-3 py-2 text-sm whitespace-nowrap transition', value.tab === t.id ? 'bg-violet text-white' : 'text-muted hover:text-text')}>{t.label}</button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel">
        {value.tab === 'topic' && (
          <div className="relative">
            <input value={value.topic} onChange={(e) => onChange({ topic: e.target.value })} maxLength={200} placeholder={initialTopic || 'I want to learn…'} aria-label="Topic to learn"
              className="w-full rounded-2xl border border-line bg-surface p-4 pr-14 text-lg outline-none focus:border-violet-text" />
            {voice.supported && (
              <button onClick={voice.toggle} aria-pressed={voice.listening} aria-label={voice.listening ? 'Stop dictating' : 'Say the topic'}
                className={cx('absolute right-3 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded-full border', voice.listening ? 'bg-danger text-white border-danger' : 'border-line text-muted hover:text-text')}><Icon name="mic" /></button>
            )}
          </div>
        )}
        {value.tab === 'text' && (
          <textarea value={value.text} onChange={(e) => onChange({ text: e.target.value })} rows={10} maxLength={200_000} placeholder="Paste an article, lecture notes, a chapter…" aria-label="Learning material text"
            className="w-full rounded-2xl border border-line bg-surface p-4 outline-none focus:border-violet-text resize-y" />
        )}
        {value.tab === 'file' && (
          <div>
            <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="Choose a file" onChange={(e) => pick(e.target.files?.[0])} />
            <button onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
              className="grid w-full place-items-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface p-10 text-center hover:border-violet-text transition">
              <Icon name="upload" size={28} className="text-violet-text" />
              <span className="font-medium">{value.file ? value.file.name : 'Choose a file or drop it here'}</span>
              <span className="text-sm text-muted">{value.file ? `${(value.file.size / 1024 / 1024).toFixed(1)} MB · choose another to replace it` : `PDF, photo of notes, diagram or text file, up to ${MAX_MB} MB`}</span>
            </button>
            {fileError && <div className="mt-3"><ErrorNote message={fileError} /></div>}
          </div>
        )}
        {value.tab === 'url' && (
          <div>
            <div className="relative">
              <Icon name="link" className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input type="url" value={value.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://…" aria-label="Web page address"
                className="w-full rounded-2xl border border-line bg-surface p-4 pl-12 outline-none focus:border-violet-text" />
            </div>
            <p className="mt-2 text-sm text-muted">Works for public article pages. Pages behind a login or built entirely in JavaScript may not be readable; paste the text instead.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export async function toMaterial(v: MaterialFormValue): Promise<MaterialInput> {
  if (v.tab === 'topic') return { topic: v.topic.trim() };
  if (v.tab === 'text') return { text: v.text.trim() };
  if (v.tab === 'url') return { url: v.url.trim() };
  return { file: await fileToInput(v.file!) };
}
export const materialReady = (v: MaterialFormValue) =>
  v.tab === 'topic' ? v.topic.trim().length > 1 : v.tab === 'text' ? v.text.trim().length > 40 : v.tab === 'url' ? /^https?:\/\/.+\..+/.test(v.url.trim()) : !!v.file;

export function Material({ query }: { query: URLSearchParams }) {
  const { state, markActivity, refresh } = useApp();
  const initialTopic = query.get('topic') ?? '';
  const [form, setForm] = useState<MaterialFormValue>({ tab: 'topic', topic: initialTopic, text: '', url: '', file: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cloud = state?.status.gemini.configured;

  async function run(sample = false) {
    setBusy(true); setError(null); markActivity();
    try {
      const { session } = await api.analyseMaterial(sample ? { useSample: true } : await toMaterial(form));
      await refresh();
      navigate(`/knowledge/${session.id}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  if (busy) return <div className="max-w-xl mx-auto"><LiveActivity title="Analysing your material…" fallback={['Understanding the material…']} /><p className="text-sm text-muted">A long document can take up to a minute.</p></div>;

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Learning material" title="What are you learning from?">
        Give LearnOS a topic, your notes, a document or a diagram. Gemini reads it and maps the concepts, their prerequisites and the usual misconceptions.
      </PageHeader>
      <Card>
        <MaterialForm value={form} onChange={(p) => setForm({ ...form, ...p })} initialTopic={initialTopic} />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" iconRight="arrow" disabled={!materialReady(form) || !cloud} onClick={() => run()}>Analyse and build my path</Button>
          <Button size="lg" onClick={() => run(true)}>Use the blockchain sample</Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Chip tone="violet"><Icon name="cloud" size={13} />Cloud AI</Chip>
          <span>Your material is sent to Gemini for analysis and is not stored by LearnOS afterwards; only the extracted concepts are kept.</span>
        </div>
        {!cloud && <p className="mt-4 rounded-xl bg-amber-soft p-3 text-sm text-amber">Analysing new material needs a Gemini key (set GEMINI_API_KEY on the server). The blockchain sample works offline.</p>}
        {error && <div className="mt-4"><ErrorNote message={error} /></div>}
      </Card>
    </div>
  );
}
