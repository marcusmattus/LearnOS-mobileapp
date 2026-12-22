import { useEffect, useRef, useState } from 'react';
import { pct, type Block, type Feedback, type PublicInteraction } from '../../shared/types';
import { useDictation } from '../lib/speech';
import { Button, Icon, SourceBadge, cx } from './ui';

/** Plain text of a lesson, for read-aloud. */
export function blocksToText(title: string, blocks: Block[]): string {
  const parts = [title];
  for (const b of blocks) {
    if (b.title) parts.push(b.title);
    if (b.text) parts.push(b.text);
    if (b.items) parts.push(b.items.map((x, i) => (b.type === 'steps' ? `Step ${i + 1}. ${x}` : x)).join('. '));
    if (b.nodes) parts.push(b.nodes.map((n) => `${n.label}: ${n.detail}`).join('. Then, '));
    if (b.left && b.right) parts.push(`${b.left.title}: ${b.left.points.join('. ')}. Compared with ${b.right.title}: ${b.right.points.join('. ')}`);
  }
  return parts.join('. ');
}

function Diagram({ block }: { block: Block }) {
  const nodes = block.nodes ?? [];
  return (
    <figure className="@container rounded-2xl border border-line bg-indigo/60 p-4 sm:p-6">
      {block.title && <figcaption className="eyebrow mb-4">{block.title}</figcaption>}
      <ol className="flex flex-col @2xl:flex-row @2xl:items-stretch gap-2 @2xl:gap-0 list-none p-0 m-0">
        {nodes.map((n, i) => (
          <li key={i} className="flex flex-col @2xl:flex-row @2xl:items-center @2xl:flex-1 min-w-0 rise" style={{ animationDelay: `${i * 110}ms` }}>
            <div className="flex-1 rounded-xl border border-violet/40 bg-surface p-3 min-w-0 flex @2xl:block items-start gap-3">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-violet text-white text-xs font-semibold num shrink-0">{i + 1}</span>
              <div className="min-w-0">
                <div className="font-semibold text-sm leading-tight @2xl:mt-2 break-words hyphens-auto">{n.label}</div>
                <p className="mt-1 text-xs text-muted leading-snug break-words">{n.detail}</p>
              </div>
            </div>
            {i < nodes.length - 1 && (
              <div className="grid place-items-center text-violet-text py-0.5 @2xl:px-0.5" aria-hidden>
                <Icon name="arrow" size={16} className="rotate-90 @2xl:rotate-0" />
              </div>
            )}
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Compare({ block }: { block: Block }) {
  const cols = [block.left!, block.right!];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {cols.map((c, i) => (
        <div key={i} className={cx('rounded-2xl border p-4', i === 1 ? 'border-violet/50 bg-violet-soft' : 'border-line bg-surface-2')}>
          <div className="font-semibold">{c.title}</div>
          <ul className="mt-2 space-y-1.5 text-sm list-none p-0">
            {c.points.map((p, j) => <li key={j} className="flex gap-2"><span className={i === 1 ? 'text-violet-text' : 'text-muted'} aria-hidden>•</span><span>{p}</span></li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function Blocks({ blocks, compact }: { blocks: Block[]; compact?: boolean }) {
  const body = compact ? 'text-sm' : 'text-lg leading-relaxed';
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'diagram': return <Diagram key={i} block={b} />;
          case 'compare': return b.left && b.right ? <Compare key={i} block={b} /> : null;
          case 'steps': return (
            <ol key={i} className="space-y-2.5 list-none p-0 m-0">
              {b.items?.map((s, j) => (
                <li key={j} className="flex gap-3 rise" style={{ animationDelay: `${j * 80}ms` }}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-soft text-violet-text text-sm font-semibold num">{j + 1}</span>
                  <span className={cx(compact ? 'text-sm' : 'text-base', 'pt-0.5')}>{s}</span>
                </li>
              ))}
            </ol>
          );
          case 'analogy': return (
            <div key={i} className="rounded-2xl border border-amber/40 bg-amber-soft p-5">
              <div className="eyebrow !text-amber mb-1.5">Think of it like this</div>
              {b.title && <div className="font-semibold text-lg mb-1">{b.title}</div>}
              <p className={compact ? 'text-sm' : 'text-base'}>{b.text}</p>
            </div>
          );
          case 'example': return (
            <div key={i} className="rounded-2xl border border-line bg-surface-2 p-5">
              <div className="eyebrow mb-1.5">{b.title ?? 'Example'}</div>
              <p className={compact ? 'text-sm' : 'text-base'}>{b.text}</p>
            </div>
          );
          case 'keypoints': return (
            <div key={i}>
              {b.title && <div className="eyebrow mb-2">{b.title}</div>}
              <ul className="space-y-2 list-none p-0 m-0">
                {b.items?.map((s, j) => <li key={j} className="flex gap-2.5"><Icon name="check" className="text-green mt-1" size={16} /><span className={compact ? 'text-sm' : 'text-base'}>{s}</span></li>)}
              </ul>
            </div>
          );
          default: return <div key={i}>{b.title && <div className="eyebrow mb-1.5">{b.title}</div>}<p className={body}>{b.text}</p></div>;
        }
      })}
    </div>
  );
}

// ---- Interactions -------------------------------------------------------------------

export type Answer = number | string[] | string;

function VoiceTextarea({ value, onChange, placeholder, disabled, label }: { value: string; onChange: (v: string) => void; placeholder: string; disabled?: boolean; label: string }) {
  const latest = useRef(value); latest.current = value;
  const voice = useDictation((t) => onChange((latest.current ? latest.current.trimEnd() + ' ' : '') + t));
  return (
    <div>
      <div className="relative">
        <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} rows={5} placeholder={placeholder} maxLength={6000}
          className="w-full rounded-2xl border border-line bg-surface-2 p-4 pr-14 text-base placeholder:text-muted focus:border-violet-text outline-none resize-y" />
        {voice.supported && (
          <button type="button" onClick={voice.toggle} disabled={disabled} aria-pressed={voice.listening} aria-label={voice.listening ? 'Stop dictating' : 'Dictate your answer'}
            className={cx('absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full border transition', voice.listening ? 'bg-danger text-white border-danger' : 'border-line bg-surface text-muted hover:text-text')}>
            {voice.listening && <span className="absolute inset-0 rounded-full border-2 border-danger pulse-ring" aria-hidden />}
            <Icon name="mic" />
          </button>
        )}
      </div>
      <div className="mt-1 text-xs text-muted" aria-live="polite">
        {voice.listening ? 'Listening… speak, then press the microphone to stop.' : voice.supported ? 'Type, or press the microphone to speak.' : 'Voice input is not available in this browser, so type your answer.'}
      </div>
    </div>
  );
}

export function InteractionView({ interaction, busy, onSubmit, sample }: { interaction: PublicInteraction; busy: boolean; onSubmit: (a: Answer) => void; sample?: string }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [text, setText] = useState('');
  useEffect(() => { setChoice(null); setOrder([]); setText(''); }, [interaction]);

  if (interaction.type === 'mcq') {
    return (
      <fieldset className="space-y-3" disabled={busy}>
        <legend className="text-xl font-semibold mb-4">{interaction.prompt}</legend>
        {interaction.options?.map((o, i) => (
          <label key={i} className={cx('flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition', choice === i ? 'border-violet-text bg-violet-soft' : 'border-line bg-surface-2 hover:border-muted')}>
            <input type="radio" name="mcq" className="mt-1 h-4 w-4 accent-[var(--violet)]" checked={choice === i} onChange={() => setChoice(i)} />
            <span>{o}</span>
          </label>
        ))}
        <Button variant="primary" size="lg" className="w-full sm:w-auto" disabled={choice === null} onClick={() => onSubmit(choice!)}>Check my answer</Button>
      </fieldset>
    );
  }

  if (interaction.type === 'order') {
    const items = interaction.items ?? [];
    const remaining = items.filter((x) => !order.includes(x));
    return (
      <div className="space-y-4">
        <p className="text-xl font-semibold">{interaction.prompt}</p>
        <div>
          <div className="eyebrow mb-2">Your order</div>
          <ol className="space-y-2 list-none p-0 m-0 min-h-12" aria-live="polite">
            {order.length === 0 && <li className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">Select the step that happens first.</li>}
            {order.map((x, i) => (
              <li key={x}>
                <button type="button" disabled={busy} onClick={() => setOrder(order.filter((y) => y !== x))} aria-label={`Remove step ${i + 1}: ${x}`}
                  className="flex w-full items-center gap-3 rounded-xl border border-violet/50 bg-violet-soft p-3 text-left text-sm">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet text-white text-xs font-semibold num">{i + 1}</span>
                  <span className="flex-1">{x}</span><Icon name="x" size={14} className="text-muted" />
                </button>
              </li>
            ))}
          </ol>
        </div>
        {remaining.length > 0 && (
          <div>
            <div className="eyebrow mb-2">Steps to place</div>
            <div className="space-y-2">
              {remaining.map((x) => (
                <button key={x} type="button" disabled={busy} onClick={() => setOrder([...order, x])}
                  className="block w-full rounded-xl border border-line bg-surface-2 p-3 text-left text-sm hover:border-violet-text transition">{x}</button>
              ))}
            </div>
          </div>
        )}
        <div className="flex gap-3">
          <Button variant="primary" size="lg" disabled={busy || remaining.length > 0} onClick={() => onSubmit(order)}>Check my order</Button>
          {order.length > 0 && <Button variant="ghost" size="lg" disabled={busy} onClick={() => setOrder([])}>Reset</Button>}
        </div>
      </div>
    );
  }

  const teach = interaction.type === 'teach_back';
  return (
    <div className="space-y-4">
      {teach && <div className="eyebrow !text-green">Teach it back</div>}
      <p className="text-xl font-semibold">{interaction.prompt}</p>
      <VoiceTextarea value={text} onChange={setText} disabled={busy} label={interaction.prompt}
        placeholder={teach ? 'Explain it in your own words. Rough is fine.' : 'Write your answer…'} />
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" size="lg" disabled={busy || text.trim().length < 3} onClick={() => onSubmit(text.trim())}>{teach ? 'Evaluate my explanation' : 'Submit answer'}</Button>
        {sample && <Button variant="ghost" size="lg" disabled={busy} onClick={() => setText(sample)}>Insert sample answer</Button>}
      </div>
    </div>
  );
}

// ---- Feedback ---------------------------------------------------------------------------

export function FeedbackView({ feedback, nextLabel, onContinue }: { feedback: Feedback; nextLabel: string; onContinue: () => void }) {
  const up = feedback.masteryTo > feedback.masteryFrom + 0.004;
  const closed = feedback.correct !== undefined;
  // A keyword-overlap estimate cannot tell a correct idea from a mention of it, so it is worded as coverage, not correctness.
  const rough = !closed && feedback.evaluatedBy === 'local-rules';
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div ref={ref} tabIndex={-1} className="rise outline-none space-y-6" aria-live="polite">
      <div>
        <div className="eyebrow mb-2">{feedback.conceptTitle ?? 'Result'} · understanding signal</div>
        {closed ? (
          <h2 className={cx('text-3xl font-semibold', feedback.correct ? 'text-green' : 'text-amber')}>{feedback.correct ? 'That\'s right.' : 'Not quite, and that\'s useful.'}</h2>
        ) : (
          <div className="flex items-end gap-4">
            <div className="num text-6xl font-semibold leading-none">{pct(feedback.understanding)}%</div>
            <div className="pb-1 text-muted">{rough ? 'of the key ideas mentioned in your answer' : 'understanding shown in your answer'}</div>
          </div>
        )}
        {!closed && (
          <div className="mt-4 h-3 rounded-full bg-surface-2 overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct(feedback.understanding)} aria-label="Understanding">
            <div className={cx('h-full rounded-full bar-fill', feedback.understanding >= 0.7 ? 'bg-green' : 'bg-violet')} style={{ width: `${pct(feedback.understanding)}%` }} />
          </div>
        )}
        <p className="mt-4 text-lg">{feedback.message}</p>
        {rough && <p className="mt-2 text-sm text-muted">This is a rough on-device estimate from keyword overlap, because neither Gemini nor Gemma is connected. It cannot judge whether an idea was explained correctly.</p>}
      </div>

      {(feedback.right.length > 0 || feedback.needsWork.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {feedback.right.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface-2 p-4">
              <div className="eyebrow mb-2">{rough ? 'Ideas your answer mentions' : 'What you got right'}</div>
              <ul className="space-y-1.5 list-none p-0 m-0">{feedback.right.map((r, i) => <li key={i} className="flex gap-2"><Icon name="check" size={16} className="text-green mt-1" /><span>{r}</span></li>)}</ul>
            </div>
          )}
          {feedback.needsWork.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface-2 p-4">
              <div className="eyebrow mb-2">{rough ? 'Ideas it does not mention' : 'What needs work'}</div>
              <ul className="space-y-1.5 list-none p-0 m-0">{feedback.needsWork.map((r, i) => <li key={i} className="flex gap-2"><span className="text-amber" aria-hidden>△</span><span>{r}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}

      {feedback.misconceptions.length > 0 && (
        <div className="rounded-2xl border border-amber/40 bg-amber-soft p-4">
          <div className="eyebrow !text-amber mb-1.5">Likely mix-up detected</div>
          {feedback.misconceptions.map((m, i) => <p key={i}>{m}</p>)}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line p-4">
        <div>
          <div className="eyebrow mb-1">Mastery estimate</div>
          <div className="num text-2xl font-semibold">
            {pct(feedback.masteryFrom)}% <span className="text-muted" aria-label="to">→</span>{' '}
            <span className={up ? 'text-green' : undefined}>{pct(feedback.masteryTo)}%</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceBadge source={feedback.evaluatedBy} verb="Evaluated by" />
          <SourceBadge source={feedback.detectedBy} verb="Learner state by" />
        </div>
      </div>

      <div>
        {!closed && feedback.understanding < 0.7 && !feedback.advanced && <p className="mb-3 text-muted">Let's strengthen the part you're missing.</p>}
        {feedback.advanced && <p className="mb-3 text-green">You have shown you can explain this. Moving on.</p>}
        <Button variant="primary" size="lg" iconRight="arrow" onClick={onContinue}>{nextLabel}</Button>
      </div>
    </div>
  );
}
