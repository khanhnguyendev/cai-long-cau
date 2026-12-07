import { Check, Hourglass, Moon, UserPlus, WifiOff } from 'lucide-react';
import { cx } from '@/platform/ui/cx';
import type { PublicSeat } from '@/apps/werewolf/engine/projections';

/** The game needs at least this many players (see validateDeck). Empty slots are shown up to it. */
export const MIN_PLAYERS = 6;

type Status = 'ready' | 'waiting' | 'offline';

function statusOf(s: PublicSeat, online: Set<string> | null): Status {
  if (online && !s.bot && !online.has(`p:${s.id}`) && !s.ready) return 'offline';
  return s.ready ? 'ready' : 'waiting';
}

const STATUS: Record<Status, { label: string; cls: string; Icon: typeof Check }> = {
  ready: { label: 'Sẵn sàng', cls: 'bg-ok/15 text-ok', Icon: Check },
  waiting: { label: 'Chưa sẵn sàng', cls: 'bg-surface-3 text-muted', Icon: Hourglass },
  offline: { label: 'Mất kết nối', cls: 'bg-warn/15 text-warn', Icon: WifiOff },
};

/** Summary line: "Cần thêm 2 người" / "4/6 sẵn sàng". */
export function lobbySummary(seats: PublicSeat[]): { missing: number; ready: number; total: number; allReady: boolean } {
  const ready = seats.filter((s) => s.ready).length;
  const missing = Math.max(0, MIN_PLAYERS - seats.length);
  return { missing, ready, total: seats.length, allReady: missing === 0 && ready === seats.length };
}

/**
 * Lobby seats as playing cards with a status, plus face-down placeholders up to MIN_PLAYERS.
 * `online` = presence keys (null to hide the offline state). `onToggle` makes cards tappable (GM).
 */
export function LobbyCards({
  seats,
  online,
  meId,
  size = 'md',
  onToggle,
}: {
  seats: PublicSeat[];
  online: Set<string> | null;
  meId?: number;
  size?: 'md' | 'xl';
  onToggle?: (seat: PublicSeat) => void;
}) {
  const xl = size === 'xl';
  const empty = Math.max(0, MIN_PLAYERS - seats.length);
  const grid = xl ? 'grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-5' : 'grid-cols-3 gap-2.5 sm:grid-cols-4';

  return (
    <ul className={cx('grid', grid)}>
      {seats.map((s, i) => {
        const st = statusOf(s, online);
        const S = STATUS[st];
        const me = s.id === meId;
        const body = (
          <>
            <span className={cx('absolute left-2.5 top-2 font-bold text-muted tabular', xl ? 'text-xl' : 'text-xs')}>{i + 1}</span>
            {me && <span className={cx('absolute right-2 top-2 rounded-full bg-primary px-2 font-bold text-on-primary', xl ? 'text-base' : 'text-[10px]')}>Bạn</span>}
            <span
              aria-hidden
              className={cx(
                'grid place-items-center rounded-full font-extrabold transition-colors duration-200',
                xl ? 'size-20 text-4xl' : 'size-12 text-xl',
                st === 'ready' ? 'bg-ok/20 text-ok' : 'bg-surface-3 text-fg',
              )}
            >
              {s.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className={cx('w-full truncate px-1 text-center font-bold', xl ? 'text-2xl' : 'text-sm')}>{s.name}</span>
            <span className={cx('inline-flex max-w-full items-center gap-1 font-semibold leading-tight', S.cls, xl ? 'rounded-full px-3 py-1 text-lg' : 'rounded-xl px-2 py-0.5 text-[11px]')}>
              <S.Icon className={xl ? 'size-5 shrink-0' : 'size-3 shrink-0'} aria-hidden />
              <span className="text-center">{s.bot && st === 'ready' ? 'Bot' : S.label}</span>
            </span>
          </>
        );
        const cardCls = cx(
          'relative flex aspect-[3/4] w-full flex-col items-center justify-center rounded-2xl border-2 bg-surface transition-[border-color,box-shadow] duration-200',
          xl ? 'gap-3 p-4' : 'gap-1.5 p-2',
          st === 'ready' ? 'border-ok/60 shadow-[0_0_0_3px_rgb(74_222_128/0.12)]' : st === 'offline' ? 'border-warn/50' : 'border-line',
          me && 'ring-2 ring-primary ring-offset-2 ring-offset-bg',
        );
        return (
          <li key={s.id}>
            {onToggle ? (
              <button
                type="button"
                className={cx(cardCls, 'cursor-pointer hover:bg-surface-2')}
                onClick={() => onToggle(s)}
                aria-label={`${s.name}: ${S.label}. Bấm để ${s.ready ? 'bỏ' : 'đánh dấu'} sẵn sàng`}
              >
                {body}
              </button>
            ) : (
              <div className={cardCls} aria-label={`${s.name}: ${S.label}`}>
                {body}
              </div>
            )}
          </li>
        );
      })}
      {Array.from({ length: empty }, (_, i) => (
        <li key={`empty-${i}`} aria-hidden>
          <div
            className={cx(
              'flex aspect-[3/4] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line text-muted/70',
              'bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.025)_0_10px,transparent_10px_20px)]',
              xl ? 'gap-3' : 'gap-1.5',
            )}
          >
            {i === 0 ? <UserPlus className={xl ? 'size-12' : 'size-7'} /> : <Moon className={xl ? 'size-12' : 'size-7'} />}
            <span className={cx('font-semibold', xl ? 'text-xl' : 'text-[11px]')}>{i === 0 ? 'Đang chờ…' : 'Trống'}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
