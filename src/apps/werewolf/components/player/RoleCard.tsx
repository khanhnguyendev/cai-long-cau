'use client';
import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { PlayerView } from '@/apps/werewolf/engine/projections';
import { ROLES } from '@/apps/werewolf/engine/roles';
import { cx } from '@/platform/ui/ui';
import { TeamBadge } from '@/apps/werewolf/components/roleUi';

/** Press-and-hold to reveal, so neighbours can't read it over your shoulder. */
export function RoleCard({ v }: { v: PlayerView }) {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(true), 350);
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    setShown(false);
  };
  useEffect(() => {
    const hide = () => document.visibilityState !== 'visible' && setShown(false);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const role = v.me.role;
  const def = role ? ROLES[role] : null;

  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-label="Nhấn giữ để xem vai trò của bạn"
        aria-pressed={shown}
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && start()}
        onKeyUp={stop}
        onBlur={stop}
        className="relative mx-auto block aspect-[3/4] w-full max-w-sm cursor-pointer touch-none select-none overflow-hidden rounded-2xl border border-line-strong bg-surface-2 p-6 text-left shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)]"
      >
        <div className={cx('flex h-full flex-col transition-[filter,opacity,transform] duration-200 ease-out', shown ? 'scale-100 opacity-100 blur-0' : 'scale-[0.97] opacity-0 blur-xl')} aria-hidden={!shown}>
          {def ? (
            <>
              <p className="font-title text-sm text-muted">Vai của bạn</p>
              <h2 className="mt-1 font-display text-6xl">{def.name}</h2>
              <div className="mt-3">{v.me.team && <TeamBadge team={v.me.team} />}</div>
              <p className="mt-6 text-lg leading-relaxed text-fg/90">{def.short}</p>
              {v.knowledge.length > 0 && (
                <ul className="mt-auto space-y-1 border-t border-line pt-4 text-sm text-fg/90">
                  {v.knowledge.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="m-auto text-center text-lg text-muted">{v.phase === 'lobby' ? 'Chưa chia bài.' : 'Bài vật lý — xem lá bài trên tay bạn.'}</p>
          )}
        </div>
        {!shown && (
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <Eye className="mx-auto size-12 text-moon" aria-hidden />
              <p className="mt-3 font-display text-4xl">Nhấn giữ để xem</p>
              <p className="mt-1 text-sm text-muted">Che màn hình khỏi người bên cạnh</p>
            </div>
          </div>
        )}
        {shown && <EyeOff className="absolute right-4 top-4 size-5 text-muted" aria-hidden />}
      </button>
    </div>
  );
}
