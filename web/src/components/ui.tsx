import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { pct, type Source } from '../../shared/types';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

const ICONS = {
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  volume: 'M4 10v4h3l5 4V6L7 10H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  shuffle: 'M4 7h3c5 0 5 10 10 10h3M17 14l3 3-3 3M4 17h3c1.6 0 2.7-1 3.6-2.3M20 7h-3c-1.6 0-2.7 1-3.6 2.3M17 4l3 3-3 3',
  cloud: 'M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5 3.75 3.75 0 0 1 17.5 18H7z',
  chip: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM9.5 9.5h5v5h-5z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  alert: 'M12 4l9 16H3L12 4zM12 10v4M12 17.2v.3',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
  play: 'M7 5l12 7-12 7V5z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  text: 'M5 6h14M12 6v13M9 19h6',
  leaf: 'M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19l7-7',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0',
  book: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5v-15zM5 20.5A2.5 2.5 0 0 0 7.5 23H19',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cx('shrink-0', className)}>
      <path d={ICONS[name]} />
    </svg>
  );
}

/** The LearnOS sprout mark: a seed above two mirrored leaf pairs. Same geometry as the Expo app's LogoMark. */
export function Logo({ size = 28, mono }: { size?: number; mono?: boolean }) {
  const id = useId().replace(/:/g, '');
  const l = mono ? 'currentColor' : `url(#${id}l)`, r = mono ? 'currentColor' : `url(#${id}r)`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      {!mono && (
        <defs>
          <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7C5CFF" /><stop offset="1" stopColor="#3D8BFF" /></linearGradient>
          <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3D8BFF" /><stop offset="1" stopColor="#47D79E" /></linearGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7C5CFF" /><stop offset="1" stopColor="#9B82FF" /></linearGradient>
        </defs>
      )}
      <circle cx="32" cy="12" r="8.5" fill={mono ? 'currentColor' : `url(#${id}s)`} />
      <path d="M32 45C32 33 24 24 12 22C12 34 20 43 32 45Z" fill={l} />
      <path d="M32 45C32 33 40 24 52 22C52 34 44 43 32 45Z" fill={r} />
      <path d="M32 60C32 48 24 39 12 37C12 49 20 58 32 60Z" fill={l} />
      <path d="M32 60C32 48 40 39 52 37C52 49 44 58 32 60Z" fill={r} />
    </svg>
  );
}

/** Mark + "Learn" + gradient "OS", optionally with the tagline. */
export function Wordmark({ size = 28, tagline }: { size?: number; tagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Logo size={size} />
      <span className="leading-none">
        <span className="font-semibold tracking-[-0.02em]" style={{ fontSize: size * 0.72 }}>Learn<span className="brand-text">OS</span></span>
        {tagline && <span className="mt-1 block text-[0.6rem] font-medium tracking-[0.28em] text-muted">ADAPT · UNDERSTAND · GROW</span>}
      </span>
    </span>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-violet text-white hover:brightness-110 shadow-[0_8px_24px_-10px_var(--violet)]',
  secondary: 'bg-surface-2 text-text border border-line hover:border-violet-text',
  ghost: 'text-muted hover:text-text hover:bg-surface-2',
  danger: 'border border-danger/50 text-danger hover:bg-danger/10',
};
export function Button({ variant = 'secondary', size = 'md', icon, iconRight, className, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; iconRight?: IconName }) {
  return (
    <button {...rest} type={rest.type ?? 'button'} className={cx(
      'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition whitespace-nowrap',
      size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-sm',
      VARIANT[variant], className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 15 : 17} />}
    </button>
  );
}

export function Card({ children, className, as: Tag = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' } & Record<string, unknown>) {
  return <Tag {...rest} className={cx('card p-5 sm:p-6', className)}>{children}</Tag>;
}

type Tone = 'violet' | 'green' | 'amber' | 'muted';
const FILL: Record<Tone, string> = { violet: 'bg-violet', green: 'bg-green', amber: 'bg-amber', muted: 'bg-muted' };
export const toneFor = (v: number): Tone => (v >= 0.8 ? 'green' : v >= 0.35 ? 'violet' : v > 0 ? 'amber' : 'muted');

/** A labelled meter. The number is always printed, so it never relies on colour alone. */
export function Bar({ label, value, tone, hint, delta }: { label: string; value: number; tone?: Tone; hint?: string; delta?: number }) {
  const p = pct(value);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}{hint && <span className="text-muted"> · {hint}</span>}</span>
        <span className="num font-semibold">
          {delta !== undefined && Math.abs(delta) >= 0.005 && (
            <span className={cx('mr-2 text-xs font-medium', delta > 0 ? 'text-green' : 'text-amber')}>{delta > 0 ? '+' : '−'}{Math.abs(Math.round(delta * 100))}</span>
          )}
          {p}%
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-surface-2 overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={label}>
        <div className={cx('h-full rounded-full bar-fill', FILL[tone ?? 'violet'])} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function Ring({ value, size = 96, stroke = 8, label, tone }: { value: number; size?: number; stroke?: number; label?: string; tone?: Tone }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = pct(value);
  const color = { violet: 'var(--violet)', green: 'var(--green)', amber: 'var(--amber)', muted: 'var(--muted)' }[tone ?? toneFor(value)];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Mastery'} ${p}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.2,0.7,0.2,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><div className="num font-semibold" style={{ fontSize: size * 0.24 }}>{p}%</div>{label && size >= 90 && <div className="text-[0.65rem] text-muted -mt-0.5">{label}</div>}</div>
      </div>
    </div>
  );
}

export function Chip({ children, tone = 'muted', className }: { children: ReactNode; tone?: Tone | 'danger'; className?: string }) {
  const t = { violet: 'bg-violet-soft text-violet-text', green: 'bg-green-soft text-green', amber: 'bg-amber-soft text-amber', muted: 'bg-surface-2 text-muted', danger: 'bg-danger/10 text-danger' }[tone];
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', t, className)}>{children}</span>;
}

const SOURCE: Record<Source, { label: string; where: string; icon: IconName; tone: Tone }> = {
  gemini: { label: 'Gemini', where: 'Cloud AI', icon: 'cloud', tone: 'violet' },
  gemma: { label: 'Gemma', where: 'Local AI', icon: 'chip', tone: 'green' },
  'local-rules': { label: 'Local rules', where: 'On device, no model', icon: 'chip', tone: 'muted' },
  cached: { label: 'Stored kit', where: 'On device, no model call', icon: 'lock', tone: 'muted' },
};
/** Says honestly what produced a piece of content, and where it ran. */
export function SourceBadge({ source, verb }: { source: Source; verb?: string }) {
  const s = SOURCE[source];
  return <Chip tone={s.tone}><Icon name={s.icon} size={13} />{verb ? `${verb} ` : ''}{s.label}<span className="opacity-70">· {s.where}</span></Chip>;
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="inline-block rounded-full border-2 border-line border-t-violet-text spin" style={{ width: size, height: size }} aria-hidden />;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
      <Icon name="alert" className="text-danger" /><span className="flex-1 min-w-48">{message}</span>
      {onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-8">
      {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
      <h1 className="text-3xl sm:text-4xl font-semibold">{title}</h1>
      {children && <p className="mt-3 max-w-2xl text-muted">{children}</p>}
    </header>
  );
}
