import type { ReactNode } from 'react';
import { useApp } from '../lib/store';
import { Card, Chip, Icon, PageHeader, cx } from '../components/ui';

const Box = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('rounded-2xl border px-4 py-3 text-center', className)}>{children}</div>;
const Down = () => <div className="grid place-items-center text-muted py-1.5" aria-hidden><Icon name="arrow" className="rotate-90" /></div>;

const TOOLS: { name: string; where: 'cloud' | 'local' | 'both'; phase: string }[] = [
  { name: 'analyze_learning_material', where: 'cloud', phase: 'Ingest' },
  { name: 'extract_knowledge_graph', where: 'local', phase: 'Ingest' },
  { name: 'evaluate_answer', where: 'both', phase: 'Measure' },
  { name: 'evaluate_teach_back', where: 'both', phase: 'Measure' },
  { name: 'detect_misconception', where: 'cloud', phase: 'Measure' },
  { name: 'update_mastery', where: 'local', phase: 'Update' },
  { name: 'update_learning_profile', where: 'local', phase: 'Update' },
  { name: 'get_learning_profile', where: 'local', phase: 'Plan' },
  { name: 'select_learning_strategy', where: 'local', phase: 'Plan' },
  { name: 'recommend_next_concept', where: 'local', phase: 'Plan' },
  { name: 'generate_lesson', where: 'both', phase: 'Plan' },
  { name: 'generate_visual_explanation', where: 'both', phase: 'Plan' },
  { name: 'create_practice', where: 'both', phase: 'Plan' },
  { name: 'create_quiz', where: 'both', phase: 'Plan' },
];

const FLOW = [
  { who: 'Learner', text: 'Answers a check incorrectly.' },
  { who: 'Engine', text: 'Scores the answer on the device. No model needed for a closed question.' },
  { who: 'Gemma', text: '"Possible confusion detected." Flags that a deeper look is worth a cloud call.' },
  { who: 'Gemini', text: 'Analyses the misconception behind that specific wrong answer.' },
  { who: 'Engine', text: 'Updates mastery and the learning profile, then ranks the strategies that fit this moment.' },
  { who: 'Gemini', text: 'As the agent, chooses a tool (for example generate_visual_explanation) and writes the step.' },
  { who: 'Learner', text: 'Completes the exercise.' },
  { who: 'Gemma', text: '"Improvement detected." The engine moves to teach-back.' },
];

export function Architecture() {
  const { state } = useApp();
  const s = state?.status;
  return (
    <div className="rise">
      <PageHeader eyebrow="Architecture" title="Two models, one learning loop">
        Gemini does the heavy multimodal reasoning in the cloud. Gemma reads learner signals on the device. The Learning Intelligence Engine decides which one each job goes to.
      </PageHeader>

      <Card className="!p-6 sm:!p-10">
        <div className="mx-auto max-w-3xl">
          <Box className="mx-auto max-w-xs border-transparent brand-gradient text-white font-semibold tracking-[0.18em]">LEARNOS</Box>
          <Down />
          <Box className="mx-auto max-w-sm border-line bg-surface-2"><div className="font-semibold">Learning Intelligence Engine</div><div className="text-xs text-muted">Hybrid control plane: routes each job local or cloud</div></Box>
          <Down />
          <div className="grid gap-4 sm:grid-cols-2">
            <Box className="border-green/50 bg-green-soft !text-left">
              <div className="flex items-center gap-2 font-semibold text-green"><Icon name="chip" />GEMMA 4 · LOCAL</div>
              <ul className="mt-2 space-y-1 text-sm list-none p-0"><li>Learner-state classification</li><li>Local profile analysis</li><li>Offline lessons and evaluation</li><li>Privacy-sensitive data stays here</li></ul>
              {s && <div className="mt-3 text-xs"><Chip tone={s.gemma.connected ? 'green' : 'amber'}>{s.gemma.connected ? 'Connected' : 'Not connected'}</Chip><p className="mt-1.5 text-muted">{s.gemma.detail}{!s.gemma.connected && ' Until then, deterministic local rules do this job and are labelled as such.'}</p></div>}
            </Box>
            <Box className="border-violet/50 bg-violet-soft !text-left">
              <div className="flex items-center gap-2 font-semibold text-violet-text"><Icon name="cloud" />GEMINI 3.7 FLASH · CLOUD</div>
              <ul className="mt-2 space-y-1 text-sm list-none p-0"><li>Multimodal reasoning (PDF, images)</li><li>Content analysis and knowledge graph</li><li>Lesson generation per strategy</li><li>Teach-back and misconception analysis</li></ul>
              {s && <div className="mt-3 text-xs"><Chip tone={s.gemini.configured ? (s.gemini.lastOk === false ? 'amber' : 'violet') : 'amber'}>{s.gemini.configured ? (s.gemini.lastOk === false ? 'Last call failed' : 'Configured') : 'No API key'}</Chip><p className="mt-1.5 text-muted font-mono break-all">{s.gemini.configured ? s.gemini.model : 'Set GEMINI_API_KEY on the server.'}</p>{s.gemini.lastError && <p className="mt-1 text-danger break-words">{s.gemini.lastError}</p>}</div>}
            </Box>
          </div>
          <Down />
          <Box className="mx-auto max-w-sm border-line bg-surface-2"><div className="font-semibold">Adaptive Learning Agent</div><div className="text-xs text-muted">Gemini function calling picks the tool; a local planner takes over offline</div></Box>
          <Down />
          <div className="grid grid-cols-3 gap-3">{['Explain', 'Practice', 'Teach back'].map((x) => <Box key={x} className="border-line bg-surface font-medium">{x}</Box>)}</div>
          <Down />
          <Box className="mx-auto max-w-xs border-amber/50 bg-amber-soft font-medium">Learner signal</Box>
          <Down />
          <Box className="mx-auto max-w-xs border-green/50 bg-green-soft font-medium">Profile update <span aria-label="and the loop repeats">↺</span></Box>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="eyebrow mb-4">One turn, step by step</div>
          <ol className="space-y-3 list-none p-0 m-0">
            {FLOW.map((f, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <Chip tone={f.who === 'Gemini' ? 'violet' : f.who === 'Gemma' ? 'green' : f.who === 'Learner' ? 'amber' : 'muted'} className="w-20 justify-center shrink-0 self-start">{f.who}</Chip>
                <span>{f.text}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <div className="eyebrow mb-4">Agent tools and where they run</div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Tool</th><th className="pb-2 font-medium">Phase</th><th className="pb-2 font-medium">Runs</th></tr></thead>
            <tbody>
              {TOOLS.map((t) => (
                <tr key={t.name} className="border-t border-line">
                  <td className="py-1.5 font-mono text-xs">{t.name}</td><td className="py-1.5 text-muted">{t.phase}</td>
                  <td className="py-1.5">{t.where === 'cloud' ? <Chip tone="violet">Cloud</Chip> : t.where === 'local' ? <Chip tone="green">Local</Chip> : <Chip>Cloud, local offline</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="eyebrow mb-3">Why this is not a chatbot</div>
        <div className="grid gap-5 sm:grid-cols-3 text-sm">
          <div><div className="font-semibold">It keeps a model of you</div><p className="mt-1 text-muted">Every answer, hesitation and "teach me another way" moves a profile of which teaching approaches are working. A chat has no such state.</p></div>
          <div><div className="font-semibold">It chooses the method, not just the words</div><p className="mt-1 text-muted">Twelve distinct strategies with different shapes: diagram, analogy, ordering task, teach-back. Asking again changes the method.</p></div>
          <div><div className="font-semibold">It measures before it moves on</div><p className="mt-1 text-muted">"I understand" is treated as a signal to verify. Mastery only rises on demonstrated understanding.</p></div>
        </div>
      </Card>
    </div>
  );
}
