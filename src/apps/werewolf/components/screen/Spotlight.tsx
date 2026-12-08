'use client';
import { useEffect, useRef, useState } from 'react';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { toneOf, tokenize, type LogTone } from '@/apps/werewolf/client/logFormat';
import { Line, TONE } from '@/apps/werewolf/components/PublicLog';
import { cx, hueFor } from '@/platform/ui/ui';

const SHOW_MS = 4200;
/** Lines worth stopping the room for. The vote note ("X được bầu làm Đội Trưởng") is skipped: its "là Đội Trưởng" line follows. */
const SPOT: LogTone[] = ['death', 'win', 'reveal', 'captain'];
const worth = (text: string) => SPOT.includes(toneOf(text)) && !/^Bắt đầu|được bầu làm Đội Trưởng|^Không ai được bầu/.test(text);

const GLOW: Partial<Record<LogTone, string>> = {
  death: 'bg-danger/40',
  win: 'bg-moon/45',
  captain: 'bg-warn/35',
  reveal: 'bg-solo/40',
};

/**
 * The authored moment of the TV: when something the room should see happens, it cuts in over the
 * board for a few seconds, then folds back into the log. Only lines that arrive while the screen is
 * open are shown; reloading never replays old news. Tap to skip.
 */
export function Spotlight({ v }: { v: PublicView }) {
  const seen = useRef<number | null>(null);
  const [queue, setQueue] = useState<{ t: number; text: string }[]>([]);

  useEffect(() => {
    const newest = v.log.length ? v.log[v.log.length - 1].t : 0;
    if (seen.current === null) {
      seen.current = newest;
      return;
    }
    const fresh = v.log.filter((e) => e.t > seen.current! && worth(e.text));
    seen.current = Math.max(seen.current, newest);
    if (fresh.length) setQueue((q) => [...q, ...fresh.map((e) => ({ t: e.t, text: e.text }))].slice(-6));
  }, [v.log]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => clearTimeout(id);
  }, [current]);

  if (!current) return null;
  const tone = toneOf(current.text);
  const T = TONE[tone];
  const names = v.seats.map((s) => s.name);
  const who = tokenize(current.text, names).find((p) => p.kind === 'name')?.text;
  const seat = who ? v.seats.find((s) => s.name === who) : undefined;

  return (
    <div
      key={current.t + current.text}
      className="tv-spot-bg fixed inset-0 z-40 flex cursor-pointer items-center justify-center bg-black/55 p-4 backdrop-blur-md sm:p-10"
      onClick={() => setQueue((q) => q.slice(1))}
      role="status"
      aria-live="assertive"
    >
      <div className="tv-spot-in relative w-full max-w-6xl overflow-hidden rounded-3xl border border-line bg-surface/95 px-6 py-8 sm:px-10 sm:py-10 xl:rounded-[32px] xl:px-14 xl:py-12 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.9)]">
        <div className={cx('pointer-events-none absolute -right-24 -top-24 size-96 rounded-full blur-3xl', GLOW[tone] ?? 'bg-primary/30')} aria-hidden />
        <div className="relative flex flex-col items-center gap-6 text-center sm:flex-row sm:gap-10 sm:text-left">
          {seat ? (
            <span
              className={cx('avatar relative size-24 shrink-0 text-5xl font-semibold sm:size-32 sm:text-6xl xl:size-40 xl:text-7xl', tone === 'death' && 'grayscale')}
              data-empty={tone === 'death' ? '' : undefined}
              style={{ '--h': hueFor(seat.name, seat.id) } as React.CSSProperties}
              aria-hidden
            >
              {seat.name.slice(0, 1).toUpperCase()}
              <span className={cx('tv-pop absolute -bottom-2 -right-2 grid size-11 place-items-center rounded-xl shadow-lg sm:size-14 xl:size-16 xl:rounded-2xl', T.tile, 'bg-surface')} style={{ animationDelay: '350ms' }}>
                <T.Icon className="size-6 sm:size-8 xl:size-9" />
              </span>
            </span>
          ) : (
            <span className={cx('grid size-24 shrink-0 place-items-center rounded-3xl sm:size-32 xl:size-40 xl:rounded-[28px]', T.tile)} aria-hidden>
              <T.Icon className="size-12 sm:size-16 xl:size-20" />
            </span>
          )}
          <p className="min-w-0 font-display text-3xl leading-[1.08] sm:text-5xl xl:text-6xl text-balance text-fg/90">
            <Line text={current.text} names={names} huge />
          </p>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-surface-3">
          <div className={cx('tv-drain h-full', tone === 'death' ? 'bg-danger' : tone === 'win' ? 'bg-moon' : tone === 'captain' ? 'bg-warn' : 'bg-primary')} style={{ animationDuration: `${SHOW_MS}ms` }} />
        </div>
      </div>
      {queue.length > 1 && <p className="absolute bottom-6 text-lg font-semibold sm:bottom-10 sm:text-2xl text-white/70">+{queue.length - 1} sự kiện tiếp theo</p>}
    </div>
  );
}
