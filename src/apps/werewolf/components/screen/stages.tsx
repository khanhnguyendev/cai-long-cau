'use client';
import { Check, Crown, Maximize, Mic, Moon, Sun, Trophy, WifiOff } from 'lucide-react';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { WINNER_LABEL } from '@/apps/werewolf/engine/win';
import { toneOf } from '@/apps/werewolf/client/logFormat';
import { Line, TONE } from '@/apps/werewolf/components/PublicLog';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { VoteResult, phaseTitle, seatName } from '@/apps/werewolf/components/shared';
import { Avatar, Button, Countdown, cx, hueFor, remainingMs, useNow } from '@/platform/ui/ui';

// ---------- live bar ----------
function stageLabel(v: PublicView): string | null {
  if (v.phase === 'lobby') return 'Phòng chờ';
  if (v.phase === 'night') return 'Ban đêm';
  if (v.phase === 'end') return 'Kết thúc';
  const d = v.day;
  if (!d) return null;
  if (d.vote) return d.vote.kind === 'captain' ? 'Bầu Đội Trưởng' : d.vote.kind === 'confirm' ? 'Xác nhận' : 'Bỏ phiếu';
  if (d.speaking?.current != null) return d.speaking.kind === 'intro' ? 'Tự giới thiệu' : d.speaking.kind === 'defense' ? 'Biện hộ' : 'Tranh luận';
  if (d.stage === 'dawn') return 'Trời sáng';
  if (d.stage === 'result') return 'Kết quả';
  return 'Thảo luận';
}

/** Top of the TV: live state, phase, phones connected, room code. */
export function LiveBar({ v, code, online, connected, dim }: { v: PublicView; code: string; online: Set<string>; connected: boolean; dim?: boolean }) {
  const phones = v.seats.filter((s) => !s.bot);
  const on = phones.filter((s) => online.has(`p:${s.id}`)).length;
  const label = stageLabel(v);
  return (
    <header className={cx('relative z-10 flex items-center justify-between gap-6', dim && 'opacity-80')}>
      <div className="flex min-w-0 items-center gap-5">
        {connected ? (
          <span className="inline-flex items-center gap-2.5 rounded-full bg-danger/15 px-4 py-1.5 text-lg font-bold text-danger-fg">
            <span className="tv-live-dot size-3 rounded-full bg-danger" aria-hidden />
            Trực tiếp
          </span>
        ) : (
          <span className="inline-flex items-center gap-2.5 rounded-full bg-warn/15 px-4 py-1.5 text-lg font-bold text-warn">
            <WifiOff className="size-5" aria-hidden />
            Mất kết nối
          </span>
        )}
        {/* at night the stage itself carries the big "Đêm N" */}
        <h1 key={`title:${phaseTitle(v)}`} className={cx('tv-focus font-display text-6xl 2xl:text-7xl', v.phase === 'night' && 'sr-only')}>
          {phaseTitle(v)}
        </h1>
        {label && label !== phaseTitle(v) && v.phase !== 'lobby' && v.phase !== 'night' && (
          <span key={`label:${label}`} className="tv-pop rounded-full border border-line bg-surface px-4 py-1.5 text-2xl font-semibold text-fg/90">
            {label}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-6">
        {phones.length > 0 && (
          <div className="flex items-center gap-3" aria-label={`${on}/${phones.length} điện thoại đang kết nối`}>
            <span className="flex -space-x-1" aria-hidden>
              {phones.map((s) => (
                <span key={s.id} className={cx('size-3 rounded-full ring-2 ring-bg transition-colors duration-500', online.has(`p:${s.id}`) ? 'bg-ok' : 'bg-surface-3')} />
              ))}
            </span>
            <span className="text-xl font-semibold text-muted tabular">
              {on}/{phones.length} điện thoại
            </span>
          </div>
        )}
        <p className="font-title text-2xl text-muted">
          Phòng <span className="tracking-[0.15em] text-fg">{code}</span>
        </p>
        <Button variant="ghost" aria-label="Toàn màn hình" icon={<Maximize className="size-6" aria-hidden />} onClick={() => document.documentElement.requestFullscreen?.()} />
      </div>
    </header>
  );
}

// ---------- shared bits ----------
/** A bar that drains with the real timer; frozen while paused. */
export function TimeBar({ deadline, paused, totalSec }: { deadline: number | null; paused: number | null; totalSec: number }) {
  const now = useNow(250);
  const ms = remainingMs(deadline, paused, now);
  if (ms === null || totalSec <= 0) return null;
  const frac = Math.max(0, Math.min(1, ms / (totalSec * 1000)));
  const warn = ms <= 10_000;
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
      <div
        className={cx('h-full origin-left rounded-full transition-[transform,background-color] duration-300 ease-linear', warn ? 'bg-warn' : 'bg-primary')}
        style={{ transform: `scaleX(${frac})` }}
      />
    </div>
  );
}

function Eq({ paused }: { paused?: boolean }) {
  return (
    <span className="tv-eq flex h-12 items-end gap-1.5" data-paused={paused || undefined} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="h-full w-2 rounded-full bg-moon" />
      ))}
    </span>
  );
}

function Face({ v, id, className }: { v: PublicView; id: number; className?: string }) {
  const s = v.seats.find((x) => x.id === id);
  if (!s) return null;
  return (
    <span aria-hidden className={cx('avatar font-semibold', className)} style={{ '--h': hueFor(s.name, s.id) } as React.CSSProperties}>
      {s.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const card = 'rounded-[28px] border border-line bg-surface p-8';

// ---------- dawn ----------
export function DawnStage({ v }: { v: PublicView }) {
  const d = v.day;
  if (!d || !d.announcements.length) return null;
  const names = v.seats.map((s) => s.name);
  return (
    <section className={cx(card, 'relative overflow-hidden')} aria-live="polite">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-96 -translate-x-1/2 rounded-full bg-warn/15 blur-3xl" aria-hidden />
      <h2 className="relative flex items-center gap-4 font-display text-5xl">
        <Sun className="tv-sunrise size-14 text-warn" aria-hidden />
        Đêm qua
      </h2>
      <ul className="settle relative mt-6 flex flex-col gap-3">
        {d.announcements.map((a, i) => {
          const tone = toneOf(a);
          const T = TONE[tone];
          return (
            <li key={i} className={cx('flex items-center gap-5 rounded-2xl px-5 py-4 text-3xl', T.row ?? 'bg-surface-2')}>
              <span className={cx('grid size-14 shrink-0 place-items-center rounded-2xl', T.tile)}>
                <T.Icon className="size-8" aria-hidden />
              </span>
              <span className="leading-snug">
                <Line text={a} names={names} big />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- speaker ----------
export function SpeakerStage({ v }: { v: PublicView }) {
  const sp = v.day?.speaking;
  if (!sp) return null;
  const kind = sp.kind === 'intro' ? 'Tự giới thiệu' : sp.kind === 'defense' ? 'Biện hộ' : 'Tranh luận';
  if (sp.current === null) {
    return (
      <section className={cx(card, 'flex items-center gap-5')}>
        <span className="grid size-16 place-items-center rounded-2xl bg-ok/15 text-ok">
          <Check className="size-9" aria-hidden />
        </span>
        <div>
          <p className="text-2xl text-muted">{kind}</p>
          <p className="font-display text-5xl">Mọi người đã nói xong.</p>
        </div>
      </section>
    );
  }
  const paused = sp.pausedRemaining !== null;
  return (
    <section className={cx(card, 'flex flex-col gap-6')} aria-live="polite">
      <div className="flex items-center justify-between gap-6">
        <div key={sp.current} className="tv-focus flex min-w-0 items-center gap-7">
          <span className="relative">
            <Face v={v} id={sp.current} className={cx('size-32 text-6xl', !paused && 'tv-ring')} />
            <Mic className="absolute -bottom-1 -right-1 size-11 rounded-full bg-moon p-2 text-bg" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-semibold text-muted">
              {kind}
              {sp.kind !== 'defense' && <span className="tabular"> · đã nói {sp.done.length}/{v.aliveCount}</span>}
              {paused && <span className="text-warn"> · tạm dừng</span>}
            </p>
            <p className="flex items-center gap-5 truncate font-display text-7xl">
              {seatName(v, sp.current)}
              <Eq paused={paused} />
            </p>
          </div>
        </div>
        <Countdown deadline={sp.deadline} paused={sp.pausedRemaining} size="lg" label="Thời gian nói" />
      </div>
      <TimeBar deadline={sp.deadline} paused={sp.pausedRemaining} totalSec={sp.durationSec} />
      {sp.next !== null && (
        <p className="flex items-center gap-3 text-2xl text-muted">
          Tiếp theo
          <Face v={v} id={sp.next} className="size-10 text-lg" />
          <span className="font-semibold text-fg">{seatName(v, sp.next)}</span>
        </p>
      )}
    </section>
  );
}

// ---------- vote ----------
export function VoteStage({ v }: { v: PublicView }) {
  const d = v.day!;
  const vote = d.vote!;
  const title = vote.kind === 'captain' ? 'Bầu Đội Trưởng' : vote.kind === 'confirm' ? `${seatName(v, d.accused)}: Sống hay Chết?` : vote.round > 1 ? 'Bỏ phiếu lại' : 'Bỏ phiếu treo cổ';
  const done = vote.voted.length;
  const total = vote.eligible.length;
  return (
    <section className={cx(card, 'flex flex-col gap-6')}>
      <div className="flex items-center justify-between gap-6">
        <h2 className="flex items-center gap-4 font-display text-6xl">
          {vote.kind === 'captain' && <Crown className="size-14 text-warn" aria-hidden />}
          {title}
        </h2>
        <Countdown deadline={vote.deadline} paused={vote.pausedRemaining} size="lg" label="Thời gian bỏ phiếu" />
      </div>
      <TimeBar deadline={vote.deadline} paused={vote.pausedRemaining} totalSec={v.settings.voteSeconds} />

      {vote.round > 1 && (
        <p className="flex flex-wrap items-center gap-3 text-3xl text-muted">
          Chỉ bầu giữa:
          {vote.candidates.map((c) => (
            <span key={c} className="inline-flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-1 pr-4 font-semibold text-fg">
              <Face v={v} id={c} className="size-10 text-lg" />
              {seatName(v, c)}
            </span>
          ))}
        </p>
      )}

      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-2xl font-semibold text-muted">Đã bỏ phiếu</p>
          <p key={done} className="tv-pop font-display text-5xl tabular">
            {done}
            <span className="text-3xl text-muted">/{total}</span>
          </p>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {vote.eligible.map((id, i) => (
            <span key={id} className={cx('h-3 flex-1 rounded-full transition-colors duration-500', i < done ? 'bg-ok' : 'bg-surface-3')} />
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-4 gap-3 2xl:grid-cols-5">
        {vote.eligible.map((id) => {
          const ok = vote.voted.includes(id);
          return (
            <li key={id} data-voted={ok || undefined} className={cx('flex min-w-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-2xl transition-colors duration-500', ok ? 'bg-ok/12 text-fg' : 'bg-surface-2 text-muted')}>
              <span className="tv-voter-face relative shrink-0">
                <Face v={v} id={id} className={cx('size-11 text-lg transition-opacity duration-500', !ok && 'opacity-50')} />
                {ok && <Check className="tv-pop absolute -bottom-1 -right-1 size-5 rounded-full bg-ok p-0.5 text-bg" aria-hidden />}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{seatName(v, id)}</span>
              <span className="sr-only">{ok ? 'đã bỏ phiếu' : 'chưa bỏ phiếu'}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xl text-muted">{v.settings.publicVote ? 'Bỏ phiếu công khai — hết giờ sẽ công bố kết quả và ai bầu ai.' : 'Phiếu kín — kết quả công bố cùng lúc khi hết giờ.'}</p>
    </section>
  );
}

export function ResultStage({ v }: { v: PublicView }) {
  if (!v.lastVote) return null;
  return (
    <section className={cx(card, 'tv-focus')}>
      <VoteResult v={v} r={v.lastVote} big />
    </section>
  );
}

export function PendingStage({ v }: { v: PublicView }) {
  if (!v.pending.length) return null;
  const id = v.pending[0].seat;
  return (
    <section className={cx(card, 'flex items-center gap-6 border-warn/40')}>
      <Face v={v} id={id} className="tv-ring size-20 text-4xl" />
      <p className="text-4xl">
        Đang chờ <strong className="font-semibold">{seatName(v, id)}</strong> quyết định…
      </p>
    </section>
  );
}

// ---------- night ----------
export function NightStage({ v }: { v: PublicView }) {
  return (
    <div className="relative grid flex-1 place-items-center overflow-hidden text-center" aria-live="polite">
      <div className="tv-sky" data-far aria-hidden />
      <div className="tv-sky" aria-hidden />
      <div key={v.nightNum} className="nightfall relative">
        <Moon className="tv-moon mx-auto size-36 text-moon" aria-hidden />
        <h2 className="mt-8 font-display text-[10rem] leading-[0.85]">Đêm {v.nightNum}</h2>
        <p className="mt-8 text-5xl text-muted">Đêm xuống, mọi người nhắm mắt.</p>
        <ul className="mt-12 flex flex-wrap justify-center gap-3" aria-label={`Còn ${v.aliveCount} người`}>
          {v.seats.map((s) => (
            <li key={s.id} title={s.name}>
              {s.alive ? (
                <Avatar name={s.name} index={s.id} size="md" className="text-lg" />
              ) : (
                <span className="avatar size-10 opacity-50" data-empty aria-hidden />
              )}
            </li>
          ))}
        </ul>
        <p className="mt-5 font-title text-3xl text-muted">Còn {v.aliveCount} người</p>
      </div>
    </div>
  );
}

// ---------- end ----------
export function EndStage({ v }: { v: PublicView }) {
  const winners = new Set(v.winners);
  return (
    <div className="flex flex-col gap-6">
      <section className="tv-shine tv-focus space space-werewolf rounded-[28px] p-10 text-center text-white">
        <Trophy className="tv-pop mx-auto size-24" aria-hidden />
        <h2 className="mt-4 font-display text-8xl">{v.winner ? WINNER_LABEL[v.winner] : 'Kết thúc'}</h2>
        {v.winners.length > 0 && (
          <ul className="mt-6 flex flex-wrap justify-center gap-4">
            {v.winners.map((id) => (
              <li key={id} className="flex items-center gap-3 rounded-full bg-white/15 py-1.5 pl-1.5 pr-5 text-3xl font-semibold">
                <Face v={v} id={id} className="size-12 text-xl" />
                {seatName(v, id)}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ul className="tv-flip grid grid-cols-2 gap-3 2xl:grid-cols-3">
        {v.seats.map((s) => (
          <li key={s.id} className={cx('flex items-center gap-4 rounded-2xl border bg-surface px-5 py-4 text-3xl', winners.has(s.id) ? 'border-moon/60' : 'border-line')}>
            <Face v={v} id={s.id} className={cx('size-12 shrink-0 text-xl', !s.alive && 'grayscale')} />
            <span className={cx('min-w-0 flex-1 truncate font-semibold', !s.alive && 'text-muted line-through')}>{s.name}</span>
            <RoleChip role={s.role} className="text-xl" />
          </li>
        ))}
      </ul>
    </div>
  );
}
