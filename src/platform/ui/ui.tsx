'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, AppWindow, Check, CheckCircle2, Crown, Info, Loader2, Skull, VoteIcon, WifiOff, X, XCircle } from 'lucide-react';
import { serverNow } from '@/platform/client/api';

import { cx } from './cx';
export { cx };

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_6px_16px_-8px_rgb(15_17_21/0.35)]',
  secondary: 'bg-surface text-fg border border-line-strong shadow-[0_1px_2px_rgb(0_0_0/0.06)] hover:bg-surface-2',
  ghost: 'bg-transparent text-fg hover:bg-surface-2',
  danger: 'bg-danger text-white hover:brightness-110 shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]',
  success: 'bg-ok-strong text-white hover:brightness-110 shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]',
};

type Outcome = 'busy' | 'ok' | 'err' | null;

/** A promise-like value returned by an onClick handler. */
function isThenable(v: unknown): v is PromiseLike<unknown> {
  return !!v && typeof (v as { then?: unknown }).then === 'function';
}

/** `{ ok: false }` (our action results) or a thrown error count as failure. */
function failed(v: unknown): boolean {
  return v === false || (!!v && typeof v === 'object' && (v as { ok?: unknown }).ok === false);
}

/** Ripple at the pointer + async click tracking shared by Button, SeatPicker and app-specific tap targets. */
export function usePress(onClick: ((e: React.MouseEvent<HTMLButtonElement>) => unknown) | undefined) {
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; d: number }[]>([]);
  const alive = useRef(true);
  const busy = useRef(false);
  const clear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(clear.current);
    };
  }, []);

  const handle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2.2;
    const id = Date.now() + Math.random();
    // Keyboard clicks report 0,0: ripple from the centre instead.
    const x = e.clientX || e.clientY ? e.clientX - r.left : r.width / 2;
    const y = e.clientX || e.clientY ? e.clientY - r.top : r.height / 2;
    setRipples((rs) => [...rs.slice(-2), { id, x, y, d }]);
    setTimeout(() => alive.current && setRipples((rs) => rs.filter((q) => q.id !== id)), 550);

    if (busy.current) return; // swallow repeat taps while the last one is in flight
    const out = onClick?.(e);
    if (!isThenable(out)) return;
    busy.current = true;
    clearTimeout(clear.current);
    setOutcome('busy');
    const done = (o: 'ok' | 'err' | null) => {
      busy.current = false;
      if (!alive.current) return;
      setOutcome(o);
      if (o === 'err') navigator.vibrate?.([30, 40, 30]);
      if (o) clear.current = setTimeout(() => alive.current && setOutcome(null), o === 'ok' ? 900 : 600);
    };
    // ✓ only for a real result ({ ok: true } / true); a handler that resolves to nothing
    // (e.g. it only awaited a confirm the user cancelled) just stops spinning.
    out.then(
      (v) => done(failed(v) ? 'err' : v === undefined || v === null ? null : 'ok'),
      () => done('err'),
    );
  };

  const layer = (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      {ripples.map((q) => (
        <span key={q.id} className="btn-ripple" style={{ left: q.x - q.d / 2, top: q.y - q.d / 2, width: q.d, height: q.d }} />
      ))}
    </span>
  );
  return { outcome, handle, layer };
}

/**
 * Every tap answers at once: the button sinks and ripples. When onClick returns a promise
 * (a server action), the button shows a spinner and ignores further taps until it settles,
 * then flashes ✓ when it resolves to a result, or shakes on failure (`{ ok: false }`, `false`, a throw).
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  disabled,
  onClick,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  loading?: boolean;
  icon?: ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => unknown;
}) {
  const sz = { sm: 'min-h-11 px-3 text-sm', md: 'min-h-12 px-4 text-base', lg: 'min-h-14 px-5 text-lg', xl: 'min-h-16 px-6 text-xl' }[size];
  const { outcome, handle, layer } = usePress(onClick);
  const spinning = loading || outcome === 'busy';
  const iconCls = size === 'xl' ? 'size-6' : 'size-5';
  return (
    <button
      type="button"
      className={cx(
        'btn relative isolate inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,filter,transform,box-shadow,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT[variant],
        sz,
        className,
      )}
      data-outcome={outcome ?? undefined}
      disabled={disabled || spinning}
      aria-busy={spinning || undefined}
      onClick={handle}
      {...rest}
    >
      {layer}
      {spinning ? (
        <Loader2 className={cx(iconCls, 'animate-spin')} aria-hidden />
      ) : outcome === 'ok' ? (
        <Check className={cx(iconCls, 'btn-check')} aria-hidden />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}

// ---------- Card ----------
export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-surface p-4 shadow-raised', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="font-title text-[1.0625rem] leading-tight text-fg">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}


// ---------- Switch row ----------
export function SwitchRow({ label, desc, checked, onChange, disabled }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx('flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2', disabled && 'cursor-not-allowed opacity-50')}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {desc && <span className="block text-xs text-muted">{desc}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150', checked ? 'bg-primary' : 'bg-surface-3 ring-1 ring-inset ring-line')}
      >
        <span className={cx('absolute left-0 top-1 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-150', checked ? 'translate-x-6' : 'translate-x-1')} />
      </button>
    </label>
  );
}

// ---------- Segmented ----------
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative grid auto-cols-fr grid-flow-col rounded-xl bg-surface-2 p-1 ring-1 ring-inset ring-line">
      {/* the selected plate slides between options */}
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-lg bg-plate shadow-[0_1px_2px_rgb(0_0_0/0.12),0_2px_8px_-4px_rgb(0_0_0/0.2)] transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('relative min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold transition-colors duration-[120ms] ease-[cubic-bezier(0.16,1,0.3,1)]', value === o.value ? 'text-fg' : 'text-muted hover:text-fg')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Field ----------
export function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string; children: ReactNode; id: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-fg">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && (
        <p role="alert" className="flex items-center gap-1 text-sm text-danger-fg">
          <XCircle className="size-4" aria-hidden /> {error}
        </p>
      )}
    </div>
  );
}

export const inputCls =
  'w-full min-h-12 rounded-xl border border-line-strong bg-surface px-4 text-base text-fg placeholder:text-muted transition-[border-color,box-shadow] duration-150 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15';

// ---------- Alerts ----------
export function Alert({ kind, children }: { kind: 'error' | 'warn' | 'ok' | 'info'; children: ReactNode }) {
  const map = {
    error: { cls: 'border-danger/60 bg-danger/10 text-danger-fg', Icon: XCircle },
    warn: { cls: 'border-warn/50 bg-warn/10 text-warn', Icon: AlertTriangle },
    ok: { cls: 'border-ok/50 bg-ok/10 text-ok', Icon: CheckCircle2 },
    info: { cls: 'border-line bg-surface-2 text-fg', Icon: Info },
  }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx('flex gap-2 rounded-xl border p-3 text-sm', map.cls)}>
      <map.Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// ---------- Toast ----------
const ToastCtx = createContext<(msg: string, kind?: 'error' | 'ok') => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: 'error' | 'ok' }[]>([]);
  const push = useCallback((msg: string, kind: 'error' | 'ok' = 'error') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    // Successes are a quick confirmation; errors stay long enough to read.
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'ok' ? 2200 : 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      <ConfirmHost>{children}</ConfirmHost>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3">
        {items.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : undefined} className={cx('toast-in pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_-6px_rgb(0_0_0/0.45)]', t.kind === 'error' ? 'bg-danger' : 'bg-ok-strong')}>
            {t.kind === 'error' ? <XCircle className="size-4 shrink-0" aria-hidden /> : <CheckCircle2 className="size-4 shrink-0" aria-hidden />}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---------- Confirm ----------
export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive: red confirm button, and focus starts on Hủy. */
  danger?: boolean;
}
const ConfirmCtx = createContext<(o: ConfirmOptions) => Promise<boolean>>(async (o) => window.confirm(o.title));

/** In-app replacement for window.confirm. Lives inside ToastProvider, so every app shell has it. */
function ConfirmHost({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);

  const ask = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setOpts(o);
      }),
    [],
  );
  useEffect(() => {
    const d = ref.current;
    if (opts && d && !d.open) d.showModal();
  }, [opts]);

  const settle = (v: boolean) => {
    const r = resolver.current;
    resolver.current = null;
    r?.(v);
    if (ref.current?.open) ref.current.close();
  };

  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <dialog
        ref={ref}
        onClose={() => settle(false)}
        aria-labelledby="confirm-title"
        aria-describedby={opts?.message ? 'confirm-msg' : undefined}
        className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-[20px] border border-line bg-surface p-5 text-fg shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] backdrop:bg-black/55 backdrop:backdrop-blur-[2px]"
      >
        {opts && (
          <>
            <h2 id="confirm-title" className="font-title text-lg leading-snug text-balance">
              {opts.title}
            </h2>
            {opts.message && (
              <div id="confirm-msg" className="mt-1.5 text-sm text-muted">
                {opts.message}
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="secondary" autoFocus={!!opts.danger} onClick={() => settle(false)}>
                {opts.cancelLabel ?? 'Hủy'}
              </Button>
              <Button variant={opts.danger ? 'danger' : 'primary'} autoFocus={!opts.danger} onClick={() => settle(true)}>
                {opts.confirmLabel ?? 'Đồng ý'}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

// ---------- Modal ----------
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-surface p-0 text-fg shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] backdrop:bg-black/65"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <h2 className="font-title text-lg">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-surface-2">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto p-4">{children}</div>
    </dialog>
  );
}

// ---------- Countdown ----------
export function useNow(intervalMs = 250) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function remainingMs(deadline: number | null, paused: number | null, now: number): number | null {
  if (paused !== null) return paused;
  if (deadline === null) return null;
  return Math.max(0, deadline - now);
}

export function fmt(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Countdown({
  deadline,
  paused,
  vibrate,
  size = 'md',
  label,
}: {
  deadline: number | null;
  paused: number | null;
  vibrate?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
}) {
  const now = useNow();
  const ms = remainingMs(deadline, paused, now);
  const warn = ms !== null && ms <= 10_000 && ms > 0 && paused === null;
  const buzzed = useRef<number | null>(null);
  useEffect(() => {
    if (!vibrate || !warn || deadline === null) return;
    if (buzzed.current === deadline) return;
    buzzed.current = deadline;
    if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
  }, [warn, vibrate, deadline]);
  if (ms === null) return <span className="text-muted">—</span>;
  const cls = { sm: 'text-lg', md: 'text-4xl', lg: 'text-5xl leading-none xl:text-7xl', xl: 'text-[min(22vw,12rem)] leading-none' }[size];
  return (
    <span
      role="timer"
      aria-label={label ? `${label}: còn ${Math.ceil(ms / 1000)} giây` : undefined}
      className={cx('tabular font-title', cls, warn ? 'pulse-warn text-warn' : ms === 0 ? 'text-danger-fg' : 'text-fg', paused !== null && 'opacity-60')}
    >
      {fmt(ms)}
    </span>
  );
}

// ---------- Seat picker ----------
export interface SeatLike {
  id: number;
  name: string;
  alive: boolean;
  captain?: boolean;
  lostVote?: boolean;
}

export function SeatPicker({
  seats,
  selected,
  onToggle,
  disabled,
  max = 1,
  hint,
}: {
  seats: SeatLike[];
  selected: number[];
  onToggle: (id: number) => unknown;
  disabled?: (s: SeatLike) => boolean;
  max?: number;
  hint?: (s: SeatLike) => ReactNode;
}) {
  // An async onToggle (a server action) locks the picker until it settles, and the tapped seat
  // shows as picked right away instead of waiting for the server's view to come back.
  const [busyId, setBusyId] = useState<number | null>(null);
  const shown =
    busyId === null ? selected : selected.includes(busyId) ? selected.filter((x) => x !== busyId) : max === 1 ? [busyId] : [...selected, busyId];
  const toggle = (id: number) => {
    if (busyId !== null) return;
    const r = onToggle(id);
    if (isThenable(r)) {
      setBusyId(id);
      const end = () => setBusyId(null);
      r.then(end, end);
    }
  };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role={max === 1 ? 'radiogroup' : 'group'}>
      {seats.map((s) => {
        const sel = shown.includes(s.id);
        const dis = disabled?.(s) ?? false;
        return (
          <button
            key={s.id}
            type="button"
            role={max === 1 ? 'radio' : 'checkbox'}
            aria-checked={sel}
            aria-busy={busyId === s.id || undefined}
            disabled={dis}
            onClick={() => toggle(s.id)}
            className={cx(
              'flex min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35',
              busyId !== null && busyId !== s.id && 'opacity-60',
              sel ? 'border-primary bg-primary/20' : 'border-line bg-surface-2 hover:border-line-strong',
            )}
          >
            {busyId === s.id ? (
              <span className="grid size-8 shrink-0 place-items-center" aria-hidden>
                <Loader2 className="size-5 animate-spin" />
              </span>
            ) : s.alive ? (
              <Avatar name={s.name} index={s.id} size="sm" />
            ) : (
              <span className="avatar size-8" data-empty aria-hidden><Skull className="size-4" /></span>
            )}
            {/* the hint (a role chip, "đêm trước"…) sits under the name so it never squeezes the name out */}
            <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
              <span className="flex w-full min-w-0 items-center gap-1.5">
                <span className="min-w-0 truncate font-semibold">{s.name}</span>
                {s.captain && <Crown className="size-4 shrink-0 text-moon" aria-label="Đội Trưởng" />}
              </span>
              {hint?.(s)}
            </span>
            {!s.alive && <span className="sr-only">đã chết</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Avatar (people and seats) ----------
/** Stable hue per person: seats by number, people by name. Never encodes role or team. */
export function hueFor(name: string, index?: number): number {
  if (index !== undefined) return (index * 47 + 260) % 360;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

function initialsOf(name: string, one: boolean): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? '';
  if (one || parts.length < 2) return last.slice(0, 1).toUpperCase();
  return ((parts[0][0] ?? '') + (last[0] ?? '')).toUpperCase();
}

const AVATAR_SIZE = { xs: 'size-6 text-[10px]', sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg', xl: 'size-20 text-3xl' } as const;

/** A soft disc tinted by name (or seat number) with initials. Decorative: the name is always shown next to it. */
export function Avatar({ name, index, size = 'md', className }: { name: string; index?: number; size?: keyof typeof AVATAR_SIZE; className?: string }) {
  return (
    <span aria-hidden className={cx('avatar', AVATAR_SIZE[size], className)} style={{ '--h': hueFor(name, index) } as React.CSSProperties}>
      {initialsOf(name, size === 'xs' || size === 'sm')}
    </span>
  );
}

// ---------- Status chips ----------
/**
 * `away`: still connected but the page is not on screen (another app, screen locked).
 * `compact`: icon only on phones (the words stay for screen readers), for crowded rows.
 */
export function OfflineDot({ offline, away, compact }: { offline: boolean; away?: boolean; compact?: boolean }) {
  if (!offline && !away) return null;
  const label = offline ? 'mất kết nối' : 'đang ở app khác';
  const Icon = offline ? WifiOff : AppWindow;
  return (
    <span
      title={label}
      className={cx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-0.5 text-[11px] font-semibold',
        offline ? 'bg-warn/15 text-warn' : 'bg-surface-3 text-muted',
      )}
    >
      <Icon className="size-3" aria-hidden /> <span className={cx(compact && 'max-sm:sr-only')}>{label}</span>
    </span>
  );
}

export function NoVoteChip() {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-danger/15 px-1.5 py-0.5 text-[11px] font-semibold text-danger-fg">
      <VoteIcon className="size-3" aria-hidden /> mất quyền bỏ phiếu
    </span>
  );
}

/** A spinning arc in the primary colour. Decorative: pair it with a text label. */
export function Loader({ size = 40, className }: { size?: number; className?: string }) {
  return <span aria-hidden className={cx('loader inline-block shrink-0', className)} style={{ '--s': `${size}px` } as React.CSSProperties} />;
}

/** A shimmering placeholder shaped like the content it stands for. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden className={cx('skeleton block rounded-xl', className)} style={style} />;
}

/** Waiting for a whole screen (or, `inline`, a section). Appears only after a beat, so fast loads don't flash. */
export function Spinner({ label = 'Đang tải', inline = false }: { label?: string; inline?: boolean }) {
  return (
    <div className={cx('grid place-items-center text-muted', inline ? 'min-h-48 py-10' : 'min-h-dvh')} role="status">
      <div className="loader-late flex flex-col items-center gap-4">
        <Loader size={inline ? 32 : 44} />
        <span className="loader-dots text-sm font-semibold">{label.replace(/…$/, '')}</span>
      </div>
    </div>
  );
}

// ---------- Incremental lists ----------
/**
 * Render a long list in pages: `count` grows by `step` when the sentinel nears the viewport.
 * Reset by changing `resetKey` (e.g. a filter).
 */
export function useIncremental(total: number, step: number, resetKey?: unknown) {
  const [state, setState] = useState({ key: resetKey, count: step });
  // A new filter starts again from the first page (state adjusted during render, no effect needed).
  if (state.key !== resetKey) setState({ key: resetKey, count: step });
  const count = state.key === resetKey ? state.count : step;
  const more = useCallback(() => setState((st) => ({ ...st, count: st.count + step })), [step]);
  return { count: Math.min(count, total), hasMore: count < total, more };
}

/** Invisible trigger at the end of a list: calls onVisible as it scrolls into view (400px early). */
export function LoadMore({ onVisible, label = 'Đang tải thêm' }: { onVisible: () => void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);
  useEffect(() => {
    cb.current = onVisible;
  }, [onVisible]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && cb.current(), { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} role="status" className="flex items-center justify-center gap-2.5 py-6 text-sm font-semibold text-muted">
      <Loader size={20} />
      <span className="loader-dots">{label}</span>
    </div>
  );
}
