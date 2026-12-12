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
  // iPhone Safari has no Fullscreen API: hide the button there. (Client-only: the screen renders after data loads.)
  const canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled;
  return (
    <header className={cx('relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3', dim && 'opacity-80')}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-5">
        {connected ? (
          <span className="inline-flex items-center gap-2.5 rounded-full bg-danger/15 px-3 py-1 text-sm font-bold text-danger-fg sm:px-4 sm:py-1.5 xl:text-lg">
            <span className="tv-live-dot size-3 rounded-full bg-danger" aria-hidden />
            Trực tiếp
          </span>
        ) : (
          <span className="inline-flex items-center gap-2.5 rounded-full bg-warn/15 px-3 py-1 text-sm font-bold text-warn sm:px-4 sm:py-1.5 xl:text-lg">
            <WifiOff className="size-5" aria-hidden />
            Mất kết nối
          </span>
        )}
        {/* at night the stage itself carries the big "Đêm N" */}
        <h1 key={`title:${phaseTitle(v)}`} className={cx('tv-focus font-display text-4xl sm:text-5xl xl:text-6xl 2xl:text-7xl', v.phase === 'night' && 'sr-only')}>
          {phaseTitle(v)}
        </h1>
        {label && label !== phaseTitle(v) && v.phase !== 'lobby' && v.phase !== 'night' && (
          <span key={`label:${label}`} className="tv-pop rounded-full border border-line bg-surface px-3 py-1 text-base font-semibold sm:px-4 sm:py-1.5 sm:text-xl xl:text-2xl text-fg/90">
            {label}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:gap-6">
        {phones.length > 0 && (
          <div className="flex items-center gap-3" aria-label={`${on}/${phones.length} điện thoại đang kết nối`}>
            <span className="hidden -space-x-1 sm:flex" aria-hidden>
              {phones.map((s) => (
                <span key={s.id} className={cx('size-3 rounded-full ring-2 ring-bg transition-colors duration-500', online.has(`p:${s.id}`) ? 'bg-ok' : 'bg-surface-3')} />
              ))}
            </span>
            <span className="text-sm font-semibold text-muted tabular sm:text-base xl:text-xl">
              {on}/{phones.length} điện thoại
            </span>
          </div>
        )}
        <p className="font-title text-base text-muted sm:text-xl xl:text-2xl">
          Phòng <span className="tracking-[0.15em] text-fg">{code}</span>
        </p>
        {canFullscreen && <Button variant="ghost" aria-label="Toàn màn hình" icon={<Maximize className="size-6" aria-hidden />} onClick={() => document.documentElement.requestFullscreen?.()} />}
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
    <span className="tv-eq flex h-8 shrink-0 items-end gap-1 xl:h-12 xl:gap-1.5" data-paused={paused || undefined} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="h-full w-1.5 rounded-full bg-moon xl:w-2" />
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

const card = 'rounded-3xl border border-line bg-surface p-5 sm:p-6 xl:rounded-[28px] xl:p-8';

// ---------- dawn ----------
export function DawnStage({ v }: { v: PublicView }) {
  const d = v.day;
  if (!d || !d.announcements.length) return null;
  const names = v.seats.map((s) => s.name);
  return (
    <section className={cx(card, 'relative overflow-hidden')} aria-live="polite">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-96 -translate-x-1/2 rounded-full bg-warn/15 blur-3xl" aria-hidden />
      <h2 className="relative flex items-center gap-3 font-display text-3xl xl:gap-4 xl:text-5xl">
        <Sun className="tv-sunrise size-10 text-warn xl:size-14" aria-hidden />
        Đêm qua
      </h2>
      <ul className="settle relative mt-4 flex flex-col gap-3 xl:mt-6">
        {d.announcements.map((a, i) => {
          const tone = toneOf(a);
          const T = TONE[tone];
          return (
            <li key={i} className={cx('flex items-center gap-3 rounded-2xl px-3 py-3 text-lg sm:text-2xl xl:gap-5 xl:px-5 xl:py-4 xl:text-3xl', T.row ?? 'bg-surface-2')}>
              <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl xl:size-14 xl:rounded-2xl', T.tile)}>
                <T.Icon className="size-6 xl:size-8" aria-hidden />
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
      <section className={cx(card, 'flex items-center gap-4 xl:gap-5')}>
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ok/15 text-ok xl:size-16">
          <Check className="size-7 xl:size-9" aria-hidden />
        </span>
        <div>
          <p className="text-lg text-muted xl:text-2xl">{kind}</p>
          <p className="font-display text-3xl xl:text-5xl">Mọi người đã nói xong.</p>
        </div>
      </section>
    );
  }
  const paused = sp.pausedRemaining !== null;
  // the speaker tapped "Nói xong" (manual mode): quiet the mic until the GM calls the next one
  const quiet = paused || !!sp.finished;
  return (
    <section className={cx(card, 'flex flex-col gap-4 xl:gap-6')} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div key={sp.current} className="tv-focus flex min-w-0 items-center gap-4 xl:gap-7">
          <span className="relative shrink-0">
            <Face v={v} id={sp.current} className={cx('size-20 text-4xl sm:size-24 sm:text-5xl xl:size-32 xl:text-6xl', !quiet && 'tv-ring')} />
            <Mic className="absolute -bottom-1 -right-1 size-8 rounded-full bg-moon p-1.5 text-bg xl:size-11 xl:p-2" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold text-muted sm:text-xl xl:text-2xl">
              {kind}
              {sp.kind !== 'defense' && <span className="tabular"> · đã nói {sp.done.length}/{v.aliveCount}</span>}
              {paused && <span className="text-warn"> · tạm dừng</span>}
              {sp.finished && <span className="text-ok"> · đã nói xong</span>}
            </p>
            <p className="flex items-center gap-3 font-display text-4xl sm:text-5xl xl:gap-5 xl:text-7xl">
              <span className="min-w-0 truncate">{seatName(v, sp.current)}</span>
              <Eq paused={quiet} />
            </p>
          </div>
        </div>
        {!sp.finished && <Countdown deadline={sp.deadline} paused={sp.pausedRemaining} size="lg" label="Thời gian nói" />}
      </div>
      <TimeBar deadline={sp.deadline} paused={sp.pausedRemaining} totalSec={sp.durationSec} />
      {sp.next !== null && (
        <p className="flex items-center gap-3 text-lg text-muted xl:text-2xl">
          Tiếp theo
          <Face v={v} id={sp.next} className="size-8 text-base xl:size-10 xl:text-lg" />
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
    <section className={cx(card, 'flex flex-col gap-4 xl:gap-6')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-center gap-3 font-display text-3xl sm:text-4xl xl:gap-4 xl:text-6xl">
          {vote.kind === 'captain' && <Crown className="size-9 shrink-0 text-warn xl:size-14" aria-hidden />}
          {title}
        </h2>
        <Countdown deadline={vote.deadline} paused={vote.pausedRemaining} size="lg" label="Thời gian bỏ phiếu" />
      </div>
      <TimeBar deadline={vote.deadline} paused={vote.pausedRemaining} totalSec={v.settings.voteSeconds} />

      {vote.round > 1 && (
        <p className="flex flex-wrap items-center gap-2 text-lg text-muted sm:gap-3 sm:text-2xl xl:text-3xl">
          Chỉ bầu giữa:
          {vote.candidates.map((c) => (
            <span key={c} className="inline-flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-1 pr-4 font-semibold text-fg">
              <Face v={v} id={c} className="size-8 text-base xl:size-10 xl:text-lg" />
              {seatName(v, c)}
            </span>
          ))}
        </p>
      )}

      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-lg font-semibold text-muted xl:text-2xl">Đã bỏ phiếu</p>
          <p key={done} className="tv-pop font-display text-4xl tabular xl:text-5xl">
            {done}
            <span className="text-2xl text-muted xl:text-3xl">/{total}</span>
          </p>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {vote.eligible.map((id, i) => (
            <span key={id} className={cx('h-3 flex-1 rounded-full transition-colors duration-500', i < done ? 'bg-ok' : 'bg-surface-3')} />
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
        {vote.eligible.map((id) => {
          const ok = vote.voted.includes(id);
          return (
            <li key={id} data-voted={ok || undefined} className={cx('flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-2 text-base transition-colors sm:text-lg xl:gap-3 xl:px-3 xl:py-2.5 xl:text-2xl duration-500', ok ? 'bg-ok/12 text-fg' : 'bg-surface-2 text-muted')}>
              <span className="tv-voter-face relative shrink-0">
                <Face v={v} id={id} className={cx('size-9 text-base transition-opacity xl:size-11 xl:text-lg duration-500', !ok && 'opacity-50')} />
                {ok && <Check className="tv-pop absolute -bottom-1 -right-1 size-5 rounded-full bg-ok p-0.5 text-bg" aria-hidden />}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{seatName(v, id)}</span>
              <span className="sr-only">{ok ? 'đã bỏ phiếu' : 'chưa bỏ phiếu'}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-base text-muted xl:text-xl">{v.settings.publicVote ? 'Bỏ phiếu công khai — hết giờ sẽ công bố kết quả và ai bầu ai.' : 'Phiếu kín — kết quả công bố cùng lúc khi hết giờ.'}</p>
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
    <section className={cx(card, 'flex items-center gap-4 border-warn/40 xl:gap-6')}>
      <Face v={v} id={id} className="tv-ring size-14 shrink-0 text-2xl xl:size-20 xl:text-4xl" />
      <p className="text-xl sm:text-2xl xl:text-4xl">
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
        <Moon className="tv-moon mx-auto size-20 text-moon sm:size-28 xl:size-36" aria-hidden />
        <h2 className="mt-4 font-display text-[min(24vw,10rem)] leading-[0.85] sm:mt-8">Đêm {v.nightNum}</h2>
        <p className="mt-4 px-2 text-xl text-muted sm:mt-8 sm:text-3xl xl:text-5xl">Đêm xuống, mọi người nhắm mắt.</p>
        <ul className="mt-8 flex flex-wrap justify-center gap-2 sm:gap-3 xl:mt-12" aria-label={`Còn ${v.aliveCount} người`}>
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
        <p className="mt-5 font-title text-xl text-muted xl:text-3xl">Còn {v.aliveCount} người</p>
      </div>
    </div>
  );
}

// ---------- end ----------
export function EndStage({ v }: { v: PublicView }) {
  const winners = new Set(v.winners);
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <section className="tv-shine tv-focus space space-werewolf rounded-3xl p-6 text-center text-white sm:p-8 xl:rounded-[28px] xl:p-10">
        <Trophy className="tv-pop mx-auto size-16 xl:size-24" aria-hidden />
        <h2 className="mt-4 font-display text-5xl sm:text-6xl xl:text-8xl">{v.winner ? WINNER_LABEL[v.winner] : 'Kết thúc'}</h2>
        {v.winners.length > 0 && (
          <ul className="mt-5 flex flex-wrap justify-center gap-2 sm:gap-3 xl:mt-6 xl:gap-4">
            {v.winners.map((id) => (
              <li key={id} className="flex items-center gap-2 rounded-full bg-white/15 py-1 pl-1 pr-4 text-lg font-semibold sm:text-2xl xl:gap-3 xl:py-1.5 xl:pl-1.5 xl:pr-5 xl:text-3xl">
                <Face v={v} id={id} className="size-9 text-base xl:size-12 xl:text-xl" />
                {seatName(v, id)}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ul className="tv-flip grid gap-2 sm:grid-cols-2 sm:gap-3 2xl:grid-cols-3">
        {v.seats.map((s) => (
          <li key={s.id} className={cx('flex items-center gap-3 rounded-2xl border bg-surface px-4 py-3 text-lg sm:text-2xl xl:gap-4 xl:px-5 xl:py-4 xl:text-3xl', winners.has(s.id) ? 'border-moon/60' : 'border-line')}>
            <Face v={v} id={s.id} className={cx('size-9 shrink-0 text-base xl:size-12 xl:text-xl', !s.alive && 'grayscale')} />
            <span className={cx('min-w-0 flex-1 truncate font-semibold', !s.alive && 'text-muted line-through')}>{s.name}</span>
            <RoleChip role={s.role} />
          </li>
        ))}
      </ul>
    </div>
  );
}
