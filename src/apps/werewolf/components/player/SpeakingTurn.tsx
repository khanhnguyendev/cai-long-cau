'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Check, ChevronDown, Hourglass, Mic, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { chime, setSoundEnabled, unlockAudio, useAudioReady } from '@/platform/client/chime';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { seatName } from '@/apps/werewolf/components/shared';
import { TimeBar } from '@/apps/werewolf/components/screen/stages';
import { Button, Countdown, cx } from '@/platform/ui/ui';

type Speaking = NonNullable<NonNullable<PublicView['day']>['speaking']>;

const KIND: Record<Speaking['kind'], string> = { intro: 'Tự giới thiệu', debate: 'Tranh luận', defense: 'Biện hộ' };
const HINT: Record<Speaking['kind'], string> = {
  intro: 'Giới thiệu bản thân. Không cần nói vai của mình.',
  debate: 'Nói ai bạn nghi ngờ và vì sao.',
  defense: 'Thuyết phục mọi người tha cho bạn.',
};

/** Android buzzes; iPhone has no Vibration API, so every phone also plays a chime (when unlocked and not muted). */
function notify(kind: 'turn' | 'next') {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(kind === 'turn' ? [300, 120, 300] : 120);
  chime(kind);
}

/** Identifies one turn, so a buzz or a dismissed overlay belongs to that turn only. */
const turnKey = (sp: Speaking) => `${sp.kind}:${sp.current}:${sp.done.length}`;

/** The clock, or why there is none yet. */
function Clock({ sp, size, mine }: { sp: Speaking; size: 'md' | 'xl'; mine: boolean }) {
  if (sp.finished) return null;
  if (sp.deadline === null && sp.pausedRemaining === null) {
    return (
      <span className={cx('inline-flex items-center gap-1.5 font-semibold text-muted', size === 'xl' ? 'text-xl' : 'text-sm')}>
        <Hourglass className={size === 'xl' ? 'size-6' : 'size-4'} aria-hidden />
        Chờ quản trò bấm giờ
      </span>
    );
  }
  return <Countdown deadline={sp.deadline} paused={sp.pausedRemaining} vibrate={mine} size={size} label="Thời gian nói" />;
}

function doneLabel(sp: Speaking) {
  if (sp.kind === 'defense') return 'Kết thúc biện hộ';
  return sp.auto ? 'Nói xong · chuyển người tiếp' : 'Nói xong';
}

/**
 * The speaking card on a player's phone, plus the full-screen turn when it is theirs.
 * Called: one long buzz and the turn takes over the screen (big clock, "Nói xong").
 * Next up: a short buzz and "Bạn nói tiếp theo", so nobody is caught off guard.
 */
export function SpeakingTurn({ v, me, onDone, busy }: { v: PublicView; me: number; onDone: () => unknown; busy: boolean }) {
  const sp = v.day?.speaking ?? null;
  const mine = !!sp && sp.current === me;
  const nextUp = !!sp && !mine && sp.next === me;
  const key = sp ? turnKey(sp) : '';
  const [hidden, setHidden] = useState<string | null>(null);
  const audio = useAudioReady();

  // Buzz once per turn, on the change only (not on reload or every update).
  const buzzed = useRef<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    const tag = mine ? `mine:${key}` : nextUp ? `next:${key}` : null;
    if (first.current) {
      first.current = false;
      buzzed.current = tag;
      return;
    }
    if (!tag || buzzed.current === tag) return;
    buzzed.current = tag;
    notify(mine ? 'turn' : 'next');
  }, [mine, nextUp, key]);

  if (!sp) return null;
  const overlay = mine && !sp.finished && hidden !== key;

  return (
    <>
      <section
        aria-live="polite"
        className={cx('rounded-2xl border p-4', mine ? 'border-moon bg-moon/10' : nextUp ? 'border-moon/50 bg-moon/5' : 'border-line bg-surface')}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-muted">{KIND[sp.kind]}</p>
          <button
            type="button"
            aria-pressed={audio.enabled}
            onClick={() => {
              unlockAudio();
              setSoundEnabled(!audio.enabled);
            }}
            className="-my-2 -mr-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            {audio.enabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            {audio.enabled ? 'Âm báo bật' : 'Âm báo tắt'}
          </button>
        </div>
        {audio.enabled && !audio.ready && sp.current !== null && (
          <button
            type="button"
            onClick={() => unlockAudio()}
            className="mt-2 flex w-full cursor-pointer items-center gap-2 rounded-xl bg-warn/12 px-3 py-2 text-left text-sm font-semibold text-warn"
          >
            <BellRing className="size-4 shrink-0" aria-hidden />
            Chạm vào đây để bật âm báo khi đến lượt bạn nói
          </button>
        )}
        {sp.current === null ? (
          <p className="text-xl font-bold">Đã hết lượt nói.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-title text-2xl">
                  <Mic className="size-6 shrink-0 text-moon" aria-hidden />
                  <span className="truncate">{mine ? (sp.finished ? 'Lượt của bạn' : 'Đến lượt bạn!') : seatName(v, sp.current)}</span>
                </p>
                {nextUp ? (
                  <p className="mt-0.5 text-sm font-semibold text-moon">Bạn nói tiếp theo, chuẩn bị nhé.</p>
                ) : (
                  sp.next !== null && <p className="text-sm text-muted">Tiếp theo: {seatName(v, sp.next)}</p>
                )}
              </div>
              <Clock sp={sp} size="md" mine={mine} />
            </div>
            {sp.finished && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ok">
                <Check className="size-4" aria-hidden />
                {mine ? 'Bạn đã nói xong. Chờ quản trò gọi người tiếp.' : `${seatName(v, sp.current)} đã nói xong.`}
              </p>
            )}
            {mine && !sp.finished && !overlay && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setHidden(null)}>
                  Mở to
                </Button>
                <Button loading={busy} icon={<SkipForward className="size-5" aria-hidden />} onClick={onDone}>
                  Nói xong
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Portalled to <body>: the tab panel animates with a transform, which would trap a fixed layer under the tab bar.
          Out there it carries the app's night theme itself. */}
      {overlay && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="my-turn" className="theme-night fixed inset-0 z-40 flex flex-col overflow-y-auto bg-bg text-fg">
          <div className="safe-pad mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 pt-4 pb-6">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-moon/15 px-3 py-1 text-sm font-bold text-moon">
                <span className="tv-live-dot size-2 rounded-full bg-moon" aria-hidden />
                {KIND[sp.kind]}
              </span>
              <Button variant="ghost" size="sm" icon={<ChevronDown className="size-4" aria-hidden />} onClick={() => setHidden(key)}>
                Thu nhỏ
              </Button>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
              <span className="tv-ring relative grid size-24 place-items-center rounded-full bg-moon text-bg">
                <Mic className="size-11" aria-hidden />
              </span>
              <div>
                <h2 id="my-turn" className="font-display text-5xl leading-none">
                  Đến lượt bạn
                </h2>
                <p className="mx-auto mt-3 max-w-[30ch] text-base text-muted">{HINT[sp.kind]}</p>
              </div>
              <Clock sp={sp} size="xl" mine={mine} />
              {(sp.deadline !== null || sp.pausedRemaining !== null) && (
                <div className="w-full">
                  <TimeBar deadline={sp.deadline} paused={sp.pausedRemaining} totalSec={sp.durationSec} />
                  {sp.pausedRemaining !== null && <p className="mt-2 text-sm font-semibold text-warn">Quản trò đang tạm dừng đồng hồ</p>}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Button size="xl" className="w-full" loading={busy} icon={<SkipForward className="size-6" aria-hidden />} onClick={onDone}>
                {doneLabel(sp)}
              </Button>
              {sp.next !== null && sp.kind !== 'defense' && <p className="text-center text-sm text-muted">Tiếp theo: {seatName(v, sp.next)}</p>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
