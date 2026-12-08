'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, Crown, Mic, Skull, VoteIcon, WifiOff } from 'lucide-react';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { cx, hueFor } from '@/platform/ui/ui';

/**
 * The table as seen on the TV. A beam from the centre follows the speaker, a slow sweep runs while
 * votes come in, ballots pop onto seats as they land, and a seat goes dark when its player dies.
 */
export function TvTable({ v, online, size }: { v: PublicView; online: Set<string>; size: number }) {
  const n = v.seats.length;
  const speaking = v.day?.speaking?.current ?? null;
  const vote = v.day?.vote ?? null;
  const voted = new Set(vote?.voted ?? []);
  const eligible = new Set(vote?.eligible ?? []);
  const big = size >= 720;
  // Below TV size, seats shrink to the room the ring gives each of them (a phone fits 6–16 seats).
  const n1 = Math.max(n, 3);
  const chord0 = 2 * (size / 2 - 58) * Math.sin(Math.PI / n1);
  // revealed roles add a chip under each name: leave the ring more room
  const roles = v.seats.some((s) => s.role);
  const face = big ? 96 : Math.round(Math.max(30, Math.min(roles ? 48 : 64, chord0 * (roles ? 0.5 : 0.62))));
  const small = !big && face < 52;
  const r = big ? size / 2 - 80 : size / 2 - (face / 2 + (small ? 22 : 30) + (roles ? 10 : 0));
  const labelW = big ? 160 : Math.round(Math.max(52, Math.min(112, 2 * r * Math.sin(Math.PI / n1) * 0.96)));
  const speakerIdx = speaking === null ? -1 : v.seats.findIndex((s) => s.id === speaking);
  const beam = speakerIdx < 0 ? null : (360 * speakerIdx) / Math.max(1, n);

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} aria-label="Sơ đồ chỗ ngồi">
      <div className="tv-beam" style={{ '--beam': `${beam ?? 0}deg`, opacity: beam === null ? 0 : 1 } as React.CSSProperties} aria-hidden />
      {vote && <div className="tv-sweep" aria-hidden />}

      <div className="absolute inset-[24%] grid place-items-center rounded-full border border-line bg-surface/80 text-center shadow-[0_30px_80px_-40px_rgb(0_0_0/0.9)]">
        <div>
          <p key={v.aliveCount} className={cx('tv-pop font-display tabular', big ? 'text-9xl' : small ? 'text-5xl' : 'text-7xl')}>
            {v.aliveCount}
          </p>
          <p className={cx('text-muted', big ? 'text-2xl' : small ? 'text-sm' : 'text-lg')}>còn sống / {n}</p>
          {vote && (
            <p className={cx('mt-2 font-semibold text-primary tabular', big ? 'text-2xl' : small ? 'text-sm' : 'text-base')}>
              {voted.size}/{vote.eligible.length} đã bỏ phiếu
            </p>
          )}
          {!vote && v.wolvesRemaining !== null && <p className={cx('mt-1 font-semibold text-wolf', big ? 'text-2xl' : small ? 'text-sm' : 'text-lg')}>Sói còn: {v.wolvesRemaining}</p>}
        </div>
      </div>

      <ul>
        {v.seats.map((s, i) => {
          const a = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
          const x = size / 2 + r * Math.cos(a);
          const y = size / 2 + r * Math.sin(a);
          const off = !s.bot && v.phase !== 'end' ? !online.has(`p:${s.id}`) : false;
          const isSpeaking = speaking === s.id;
          const hasVoted = voted.has(s.id);
          const waiting = !!vote && eligible.has(s.id) && !hasVoted;
          return (
            <li
              key={s.id}
              className={cx('absolute -translate-x-1/2 -translate-y-1/2 text-center transition-opacity duration-500', waiting && 'opacity-70')}
              style={{ left: x, top: y, width: labelW }}
              data-dead={s.alive ? undefined : ''}
              data-voted={hasVoted || undefined}
            >
              <div
                className={cx(
                  'tv-seat-face tv-voter-face avatar relative mx-auto font-semibold',
                  big ? 'text-4xl' : small ? 'text-base' : 'text-2xl',
                  isSpeaking && 'tv-ring',
                  waiting && 'outline-2 outline-dashed outline-offset-4 outline-line-strong',
                )}
                data-empty={s.alive ? undefined : ''}
                style={{ '--h': hueFor(s.name, s.id), width: face, height: face } as React.CSSProperties}
              >
                {s.alive ? s.name.slice(0, 1).toUpperCase() : <Skull className={big ? 'size-10' : small ? 'size-4' : 'size-7'} aria-label="đã chết" />}
                {s.captain && <Crown className={cx('absolute text-warn drop-shadow', big ? '-top-6 size-9' : small ? '-top-3 size-4' : '-top-4 size-6')} aria-label="Đội Trưởng" />}
                {isSpeaking && <Mic className={cx('absolute -bottom-2 -right-1 rounded-full bg-moon p-1 text-bg', big ? 'size-9' : small ? 'size-4 p-0.5' : 'size-6')} aria-label="đang nói" />}
                {hasVoted && <Check className={cx('tv-pop absolute -bottom-1 -right-1 rounded-full bg-ok p-1 text-bg', big ? 'size-9' : small ? 'size-4 p-0.5' : 'size-6')} aria-label="đã bỏ phiếu" />}
                {off && <WifiOff className={cx('absolute -left-1 -top-1 rounded-full bg-warn text-bg', small ? 'size-4 p-0.5' : 'size-6 p-1')} aria-label="mất kết nối" />}
                {s.lostVote && <VoteIcon className={cx('absolute -bottom-2 -left-1 rounded-full bg-danger text-white', small ? 'size-4 p-0.5' : 'size-6 p-1')} aria-label="mất quyền bỏ phiếu" />}
              </div>
              <p className={cx('mt-1.5 truncate font-semibold transition-colors duration-500', big ? 'text-2xl' : small ? 'text-xs' : 'text-base', !s.alive && 'text-muted line-through', isSpeaking && 'text-moon')}>{s.name}</p>
              {s.role && <RoleChip role={s.role} className={cx('tv-pop mt-0.5', small && 'max-w-full px-1 text-[10px]')} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The table sized to the largest square its cell allows. */
export function FitTable({ v, online }: { v: PublicView; online: Set<string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setSize(Math.max(280, Math.floor(Math.min(width, height || width))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <aside ref={ref} className="order-2 grid aspect-square min-h-0 min-w-0 place-items-center lg:aspect-auto">
      {size > 0 && <TvTable v={v} online={online} size={size} />}
    </aside>
  );
}
