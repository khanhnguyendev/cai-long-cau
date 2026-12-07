'use client';
import { createContext, useContext, useOptimistic, useTransition, type ReactNode } from 'react';
import { CalendarPlus, Check } from 'lucide-react';
import { Button, useConfirm, useToast } from '@/platform/ui/ui';
import { enroll, unenroll } from '../server/memberActions';

/**
 * Sign-up is optimistic: the button and the count change the moment you tap, while the server
 * action runs. The action re-renders the page (updateTag) in the same transition, so the real
 * values take over without a flicker; on failure the optimistic values fall back on their own.
 */
const CountCtx = createContext<{ delta: number; bump: (d: number) => void }>({ delta: 0, bump: () => {} });

export function EnrollCountProvider({ children }: { children: ReactNode }) {
  const [delta, bump] = useOptimistic(0, (d, n: number) => d + n);
  return <CountCtx.Provider value={{ delta, bump }}>{children}</CountCtx.Provider>;
}

export function EnrollCount({ count }: { count: number }) {
  const n = Math.max(0, count + useContext(CountCtx).delta);
  return (
    <span key={n} className="tv-pop inline-block font-display text-2xl">
      {n}
    </span>
  );
}

export function EnrollButton({ eventId, enrolled }: { eventId: string; enrolled: boolean }) {
  const toast = useToast();
  const ask = useConfirm();
  const { bump } = useContext(CountCtx);
  const [shown, setShown] = useOptimistic(enrolled);
  const [pending, start] = useTransition();

  const go = (next: boolean) =>
    start(async () => {
      setShown(next);
      bump(next ? 1 : -1);
      // A dropped connection rejects; catch it here so it reverts the button instead of
      // reaching the page's error boundary.
      const r = await (next ? enroll(eventId) : unenroll(eventId)).catch(() => ({ ok: false as const, error: 'Mất kết nối, thử lại nhé' }));
      toast(r.ok ? (next ? 'Đã đăng ký, hẹn gặp bạn!' : 'Đã hủy đăng ký') : r.error, r.ok ? 'ok' : 'error');
    });

  if (shown) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="tv-pop inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ok/15 px-4 font-semibold text-ok-strong">
          <Check className="size-5" aria-hidden />
          Bạn đã đăng ký
        </span>
        <Button
          variant="ghost"
          disabled={pending}
          onClick={async () => {
            if (await ask({ title: 'Hủy đăng ký?', confirmLabel: 'Hủy đăng ký', cancelLabel: 'Giữ lại', danger: true })) go(false);
          }}
        >
          Hủy
        </Button>
      </div>
    );
  }
  return (
    <Button size="lg" disabled={pending} className="w-full" icon={<CalendarPlus className="size-5" aria-hidden />} onClick={() => go(true)}>
      Đăng ký tham gia
    </Button>
  );
}
