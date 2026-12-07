'use client';
import { useState } from 'react';
import { Check, Copy, Crown, Mic, Skull, VoteIcon, WifiOff } from 'lucide-react';
import type { PublicView, PublicVoteResult } from '@/apps/werewolf/engine/projections';
import { recapToText, type Recap } from '@/apps/werewolf/engine/recap';
import { ROLES } from '@/apps/werewolf/engine/roles';
import type { RoleId } from '@/apps/werewolf/engine/types';
import { Button, cx, hueFor } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';

export function seatName(v: { seats: { id: number; name: string }[] }, id: number | null | undefined) {
  if (id === null || id === undefined) return '—';
  return v.seats.find((s) => s.id === id)?.name ?? '—';
}

export function phaseTitle(v: Pick<PublicView, 'phase' | 'nightNum' | 'dayNum'>) {
  if (v.phase === 'lobby') return 'Phòng chờ';
  if (v.phase === 'night') return `Đêm ${v.nightNum}`;
  if (v.phase === 'day') return `Ngày ${v.dayNum}`;
  return 'Kết thúc';
}

// ---------- Recap ----------
export function RecapCard({ recap, big, actions }: { recap: Recap; big?: boolean; actions?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <article className={cx('rounded-2xl border border-line bg-surface p-4', big && 'p-8')}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className={cx(big ? 'font-display text-5xl' : 'font-title text-lg')}>{recap.title}</h3>
        <div className="flex flex-wrap gap-2">
          {actions}
          {!big && (
            <Button
              size="sm"
              variant="secondary"
              icon={copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              onClick={async () => {
                await navigator.clipboard.writeText(recapToText(recap));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? 'Đã chép' : 'Sao chép'}
            </Button>
          )}
        </div>
      </header>
      <div className={cx('space-y-3', big && 'grid grid-cols-2 gap-6 space-y-0')}>
        {recap.sections.map((s, i) => (
          <section key={i}>
            <h4 className={cx('font-title text-moon', big ? 'text-3xl' : 'text-sm')}>{s.title}</h4>
            <ul className={cx('mt-1 space-y-0.5 text-muted', big ? 'text-xl' : 'text-sm')}>
              {s.lines.map((l, j) => (
                <li key={j} className="text-fg/90">
                  {l}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </article>
  );
}

// ---------- Vote status ----------
export function VoteStatus({ v, big }: { v: PublicView; big?: boolean }) {
  const vote = v.day?.vote;
  if (!vote) return null;
  return (
    <div>
      <p className={cx('mb-2 font-semibold text-muted', big ? 'text-2xl' : 'text-sm')}>
        Đã bỏ phiếu: {vote.voted.length}/{vote.eligible.length}
      </p>
      <ul className={cx('grid gap-2', big ? 'grid-cols-4' : 'grid-cols-2')}>
        {vote.eligible.map((id) => {
          const done = vote.voted.includes(id);
          return (
            <li
              key={id}
              className={cx(
                'flex items-center gap-2 rounded-xl border px-3 py-2',
                done ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-surface-2 text-muted',
                big && 'text-2xl',
              )}
            >
              {done ? <Check className="size-5 shrink-0" aria-hidden /> : <span className="size-5 shrink-0 rounded-full border border-current opacity-60" aria-hidden />}
              <span className="truncate font-semibold">{seatName(v, id)}</span>
              <span className="sr-only">{done ? 'đã bỏ phiếu' : 'chưa bỏ phiếu'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function VoteResult({ v, r, big }: { v: PublicView; r: PublicVoteResult; big?: boolean }) {
  const rows = Object.entries(r.tally)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  const label = (k: string) => (k === 'blank' ? 'Phiếu trắng' : k === 'live' ? 'Sống' : k === 'die' ? 'Chết' : seatName(v, Number(k)));
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <div className={cx('space-y-2', big && 'space-y-3')}>
      <p className={cx('font-bold', big ? 'text-3xl' : 'text-base')}>{r.note}</p>
      <ul className="space-y-1.5">
        {rows.map(([k, n]) => (
          <li key={k} className={cx('flex items-center gap-3', big ? 'text-2xl' : 'text-sm')}>
            <span className="w-32 shrink-0 truncate font-semibold">{label(k)}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-md bg-surface-2">
              <span className={cx('bar-grow block h-full', k === 'blank' ? 'bg-muted/60' : k === 'die' ? 'bg-danger' : 'bg-primary')} style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="tabular w-8 text-right font-bold">{n}</span>
          </li>
        ))}
      </ul>
      {r.notVoted.length > 0 && (
        <p className={cx('text-danger-fg', big ? 'text-xl' : 'text-xs')}>Không bỏ phiếu (tính là phiếu trắng): {r.notVoted.map((id) => seatName(v, id)).join(', ')}</p>
      )}
      {r.ballots && (
        <ul className={cx('text-muted', big ? 'text-xl' : 'text-xs')}>
          {Object.entries(r.ballots).map(([k, b]) => (
            <li key={k}>
              {seatName(v, Number(k))} → {b === 'none' ? 'không bỏ phiếu' : b === 'blank' ? 'trắng' : b === 'live' ? 'Sống' : b === 'die' ? 'Chết' : seatName(v, Number(b))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Log ----------
export function PublicLog({ v, big, limit = 30 }: { v: PublicView; big?: boolean; limit?: number }) {
  const items = v.log.slice(-limit).reverse();
  if (!items.length) return <p className="text-sm text-muted">Chưa có sự kiện.</p>;
  return (
    <ol className={cx('space-y-1.5', big ? 'text-xl' : 'text-sm')} aria-label="Nhật ký công khai">
      {items.map((e, i) => (
        <li key={`${e.t}-${i}`} className="flex gap-2">
          <span className="tabular w-8 shrink-0 font-semibold text-muted">{e.at === 'L' ? '' : e.at}</span>
          <span className="text-fg/90">{e.text}</span>
        </li>
      ))}
    </ol>
  );
}

// ---------- Seating circle ----------
export function SeatCircle({
  v,
  online,
  roles,
  size = 560,
}: {
  v: PublicView;
  online?: Set<string>;
  roles?: Record<number, RoleId | null> | null;
  size?: number;
}) {
  const n = v.seats.length;
  const speaking = v.day?.speaking?.current ?? null;
  const voted = new Set(v.day?.vote?.voted ?? []);
  const big = size >= 720;
  const r = size / 2 - (big ? 80 : 58);
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} aria-label="Sơ đồ chỗ ngồi">
      <div className="absolute inset-[24%] grid place-items-center rounded-full border border-line bg-surface text-center">
        <div>
          <p className={cx('font-display tabular', big ? 'text-9xl' : 'text-7xl')}>{v.aliveCount}</p>
          <p className={cx('text-muted', big ? 'text-2xl' : 'text-lg')}>còn sống / {n}</p>
          {v.wolvesRemaining !== null && <p className={cx('mt-1 font-semibold text-wolf', big ? 'text-2xl' : 'text-lg')}>Sói còn: {v.wolvesRemaining}</p>}
        </div>
      </div>
      <ul>
        {v.seats.map((s, i) => {
          const a = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
          const x = size / 2 + r * Math.cos(a);
          const y = size / 2 + r * Math.sin(a);
          const off = online && !s.bot && v.phase !== 'end' ? !online.has(`p:${s.id}`) : false;
          const role = s.role ?? roles?.[s.id] ?? null;
          return (
            <li key={s.id} className={cx('absolute -translate-x-1/2 -translate-y-1/2 text-center', big ? 'w-40' : 'w-28')} style={{ left: x, top: y }}>
              <div
                className={cx(
                  'avatar mx-auto font-semibold outline-offset-[3px]',
                  big ? 'size-24 text-4xl' : 'size-16 text-2xl',
                  'transition-[outline-color] duration-200',
                  !s.alive && 'opacity-60',
                  speaking === s.id ? 'outline-4 outline-moon' : voted.has(s.id) ? 'outline-3 outline-ok' : 'outline-0',
                )}
                data-empty={s.alive ? undefined : ''}
                style={{ '--h': hueFor(s.name, s.id) } as React.CSSProperties}
              >
                {s.alive ? s.name.slice(0, 1).toUpperCase() : <Skull className="size-7" aria-label="đã chết" />}
                {s.captain && <Crown className="absolute -top-3 size-6 text-moon" aria-label="Đội Trưởng" />}
                {speaking === s.id && <Mic className="absolute -bottom-2 -right-1 size-6 rounded-full bg-moon p-1 text-bg" aria-label="đang nói" />}
                {off && <WifiOff className="absolute -left-1 -top-1 size-5 rounded-full bg-warn p-0.5 text-bg" aria-label="mất kết nối" />}
                {s.lostVote && <VoteIcon className="absolute -bottom-2 -left-1 size-5 rounded-full bg-danger p-0.5 text-white" aria-label="mất quyền bỏ phiếu" />}
              </div>
              <p className={cx('mt-1 truncate font-semibold', big ? 'text-2xl' : 'text-base', !s.alive && 'text-muted line-through')}>{s.name}</p>
              {role && <RoleChip role={role} className="mt-0.5" />}
              {s.lostVote && <p className="text-xs font-semibold text-danger-fg">Không được bỏ phiếu</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function roleName(r: RoleId | null | undefined) {
  return r ? ROLES[r].name : 'Chưa rõ';
}
