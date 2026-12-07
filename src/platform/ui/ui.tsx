'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Crown, Loader2, Skull, VoteIcon, WifiOff, X, XCircle } from 'lucide-react';
import { serverNow } from '@/platform/client/api';

import { cx } from './cx';
export { cx };

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'bg-surface-2 text-fg hover:bg-surface-3 border border-line',
  ghost: 'bg-transparent text-fg hover:bg-surface-2',
  danger: 'bg-danger text-white hover:bg-red-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' | 'xl'; loading?: boolean; icon?: ReactNode }) {
  const sz = { sm: 'min-h-10 px-3 text-sm', md: 'min-h-12 px-4 text-base', lg: 'min-h-14 px-5 text-lg', xl: 'min-h-16 px-6 text-xl' }[size];
  return (
    <button
      type="button"
      className={cx(
        'inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT[variant],
        sz,
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

// ---------- Card ----------
export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-surface p-4', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-bold text-fg">{title}</h2>}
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
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150', checked ? 'bg-primary' : 'bg-surface-3')}
      >
        <span className={cx('absolute top-1 size-5 rounded-full bg-white transition-transform duration-150', checked ? 'translate-x-6' : 'translate-x-1')} />
      </button>
    </label>
  );
}

// ---------- Segmented ----------
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold transition-colors duration-150', value === o.value ? 'bg-primary text-white' : 'text-muted hover:text-fg')}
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
  'w-full min-h-12 rounded-xl border border-line bg-surface-2 px-4 text-base text-fg placeholder:text-muted/70 focus:border-primary focus:outline-none';

// ---------- Alerts ----------
export function Alert({ kind, children }: { kind: 'error' | 'warn' | 'ok' | 'info'; children: ReactNode }) {
  const map = {
    error: { cls: 'border-danger/50 bg-danger/10 text-danger-fg', Icon: XCircle },
    warn: { cls: 'border-warn/40 bg-warn/10 text-warn', Icon: AlertTriangle },
    ok: { cls: 'border-ok/40 bg-ok/10 text-ok', Icon: CheckCircle2 },
    info: { cls: 'border-line bg-surface-2 text-fg', Icon: AlertTriangle },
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
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3">
        {items.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto max-w-md rounded-xl border px-4 py-3 text-sm font-medium shadow-lg', t.kind === 'error' ? 'border-danger/50 bg-[#2a1216] text-danger-fg' : 'border-ok/40 bg-[#10261b] text-ok')}>
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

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
      className="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-surface-2">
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
  size?: 'sm' | 'md' | 'xl';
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
  const cls = { sm: 'text-lg', md: 'text-4xl', xl: 'text-[min(22vw,12rem)] leading-none' }[size];
  return (
    <span
      role="timer"
      aria-label={label ? `${label}: còn ${Math.ceil(ms / 1000)} giây` : undefined}
      className={cx('tabular font-extrabold', cls, warn ? 'pulse-warn text-warn' : ms === 0 ? 'text-danger-fg' : 'text-fg', paused !== null && 'opacity-60')}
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
  onToggle: (id: number) => void;
  disabled?: (s: SeatLike) => boolean;
  max?: number;
  hint?: (s: SeatLike) => ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role={max === 1 ? 'radiogroup' : 'group'}>
      {seats.map((s) => {
        const sel = selected.includes(s.id);
        const dis = disabled?.(s) ?? false;
        return (
          <button
            key={s.id}
            type="button"
            role={max === 1 ? 'radio' : 'checkbox'}
            aria-checked={sel}
            disabled={dis}
            onClick={() => onToggle(s.id)}
            className={cx(
              'flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-35',
              sel ? 'border-primary bg-primary/25 text-white' : 'border-line bg-surface-2 hover:bg-surface-3',
            )}
          >
            {!s.alive && <Skull className="size-4 shrink-0 text-muted" aria-label="đã chết" />}
            {s.captain && <Crown className="size-4 shrink-0 text-moon" aria-label="Đội Trưởng" />}
            <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
            {hint?.(s)}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Status chips ----------
export function OfflineDot({ offline }: { offline: boolean }) {
  if (!offline) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-1.5 py-0.5 text-[11px] font-semibold text-warn">
      <WifiOff className="size-3" aria-hidden /> mất kết nối
    </span>
  );
}

export function NoVoteChip() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-1.5 py-0.5 text-[11px] font-semibold text-danger-fg">
      <VoteIcon className="size-3" aria-hidden /> mất quyền bỏ phiếu
    </span>
  );
}

export function Spinner({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center text-muted" role="status">
      <div className="flex items-center gap-2">
        <Loader2 className="size-5 animate-spin" aria-hidden /> {label}
      </div>
    </div>
  );
}
