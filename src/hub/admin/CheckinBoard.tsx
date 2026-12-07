'use client';
import QRCode from 'qrcode';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize } from 'lucide-react';
import { Alert } from '@/platform/ui/ui';
import { checkinBoard } from '../server/actions';
import { Avatar } from '../components/Avatar';

type Board = Extract<Awaited<ReturnType<typeof checkinBoard>>, { ok: true }>;

const POLL_MS = 4000;

/** Full-screen QR for the door (phone or TV): new code every minute, arrivals appear live. */
export function CheckinBoard({ eventId }: { eventId: string }) {
  const [b, setB] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);
  const lastPath = useRef('');

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const r = await checkinBoard(eventId);
      if (!alive) return;
      if (!r.ok) return setError(r.error);
      setError(null);
      setB(r);
      const ids = new Set(r.arrived.map((a) => a.id));
      if (known.current) {
        const added = [...ids].filter((id) => !known.current!.has(id));
        if (added.length) {
          setFresh(new Set(added));
          setTimeout(() => alive && setFresh(new Set()), 6000);
        }
      }
      known.current = ids;
      if (r.path !== lastPath.current) {
        lastPath.current = r.path;
        setQr(await QRCode.toDataURL(new URL(r.path, location.origin).toString(), { margin: 1, width: 720, color: { dark: '#0d1214', light: '#ffffff' } }));
      }
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [eventId]);

  const latest = b?.arrived.find((a) => fresh.has(a.id));

  return (
    <div className="theme-night flex min-h-dvh flex-col bg-[#0c0a18] p-4 text-fg sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/admin/events/${eventId}`} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface-2 py-1 pl-2 pr-4 text-sm font-semibold hover:bg-surface-3">
          <ArrowLeft className="size-5" aria-hidden />
          Sửa sự kiện
        </Link>
        <button
          type="button"
          onClick={() => void document.documentElement.requestFullscreen?.()}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-fg"
        >
          <Maximize className="size-4" aria-hidden />
          Toàn màn hình
        </button>
      </div>

      {error && (
        <div className="mx-auto mt-6 w-full max-w-md">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      <div className="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-14">
        <section className="flex flex-col items-center gap-5 text-center">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted">
            <span className="tv-live-dot size-2.5 rounded-full bg-ok" aria-hidden />
            Check-in
          </p>
          <h1 className="max-w-[18ch] font-display text-4xl leading-[1.02] text-balance sm:text-6xl">{b?.title ?? '…'}</h1>
          <div className="relative aspect-square w-full max-w-[min(26rem,70vh)] rounded-[28px] bg-white p-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8)]">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={qr} src={qr} alt="Mã QR check-in" className="tv-focus size-full" />
            ) : (
              <div className="skeleton size-full rounded-2xl" style={{ backgroundColor: 'rgb(0 0 0 / 0.06)', ['--sheen' as string]: 'rgb(255 255 255 / 0.9)' }} />
            )}
          </div>
          <p className="max-w-[34ch] text-pretty text-lg text-fg/80">Mở camera điện thoại, quét mã, đăng nhập Google là xong. Mã tự đổi mỗi phút.</p>
        </section>

        <section aria-live="polite" className="flex min-h-0 flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 sm:p-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-title text-xl">Đã tới</h2>
            <p className="font-display text-5xl tabular">
              <span key={b?.arrived.length} className="tv-pop inline-block">
                {b?.arrived.length ?? 0}
              </span>
              {!!b?.enrolled && <span className="text-2xl text-muted">/{b.enrolled}</span>}
            </p>
          </div>
          {latest && (
            <p key={latest.id} className="tv-spot-in flex items-center gap-3 rounded-2xl bg-ok/15 p-3 font-semibold text-ok">
              <Avatar name={latest.name} />
              Chào {latest.name}!
            </p>
          )}
          {b && b.arrived.length === 0 && <p className="py-8 text-center text-muted">Chưa ai check-in.</p>}
          <ul className="grid grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {b?.arrived.map((a) => (
              <li key={a.id} className={`tv-pop flex min-w-0 items-center gap-2 rounded-2xl p-2 ${fresh.has(a.id) ? 'bg-ok/20 text-ok' : 'bg-surface-2'}`}>
                <Avatar name={a.name} size="sm" />
                <span className="truncate text-sm font-semibold">{a.name}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
