'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Crown, Maximize, Moon, Trophy, WifiOff } from 'lucide-react';
import { api } from '@/platform/client/api';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { useRoom, useTicker } from '@/apps/werewolf/client/useRoom';
import { WINNER_LABEL } from '@/apps/werewolf/engine/win';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { Alert, Button, Countdown, Spinner, cx } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { PublicLog, RecapCard, SeatCircle, VoteResult, VoteStatus, phaseTitle, seatName } from '@/apps/werewolf/components/shared';
import { Announcements, SpeakerBox } from '@/apps/werewolf/components/player/DayPanel';
import { LobbyCards, lobbySummary } from '@/apps/werewolf/components/LobbyCards';

export default function ScreenApp({ code }: { code: string }) {
  const [registered, setRegistered] = useState(false);
  const [regErr, setRegErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      try {
        await ensureSession();
        await api(`/api/werewolf/rooms/${code}/join`, { method: 'POST', body: { as: 'screen' } });
        setRegistered(true);
      } catch (e) {
        setRegErr(e instanceof Error ? e.message : 'Lỗi');
      }
    })();
  }, [code]);
  const { view, error, online, connected } = useRoom(code, 'screen', null, registered);
  const v = view?.as === 'screen' ? view.pub : null;
  const deadline = v?.day?.vote?.deadline ?? v?.day?.speaking?.deadline ?? null;
  useTicker(code, 'screen', deadline, v?.phase === 'night' && v.settings.nightMode === 'auto', !!v);

  if (regErr || (error && !v)) return <main className="p-10"><Alert kind="error">{regErr ?? error?.message}</Alert></main>;
  if (!v) return <Spinner />;

  if (v.phase === 'night') return <NightScreen v={v} />;

  return (
    <div className="grid min-h-dvh grid-cols-1 gap-6 p-6 xl:grid-cols-[1fr_minmax(0,620px)] xl:p-10">
      <section className="flex min-w-0 flex-col gap-6">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="font-title text-2xl text-muted">Phòng <span className="tracking-[0.15em] text-fg">{code}</span></p>
            <h1 className="mt-3 font-display text-8xl">{phaseTitle(v)}</h1>
          </div>
          <div className="flex items-center gap-3">
            {!connected && <span className="flex items-center gap-2 text-xl text-warn"><WifiOff className="size-6" aria-hidden />Mất kết nối</span>}
            <Button variant="ghost" aria-label="Toàn màn hình" icon={<Maximize className="size-6" aria-hidden />} onClick={() => document.documentElement.requestFullscreen?.()} />
          </div>
        </header>

        {v.phase === 'lobby' && <Lobby v={v} code={code} online={online} />}
        {v.recaps.map((r) => (
          <RecapCard key={r.key} recap={r} big />
        ))}
        {v.phase === 'day' && <DayScreen v={v} />}
        {v.phase === 'end' && <EndScreen v={v} />}
      </section>

      {v.phase !== 'lobby' && (
        <aside className="flex min-w-0 flex-col gap-6">
          <div className="overflow-hidden">
            <SeatCircle v={v} online={online} size={600} />
          </div>
          <div className="rounded-2xl border border-line bg-surface p-6">
            <h2 className="mb-3 border-b border-line pb-2 font-title text-3xl">Nhật ký</h2>
            <div className="max-h-[32vh] overflow-y-auto pr-2">
              <PublicLog v={v} big limit={20} />
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

function NightScreen({ v }: { v: PublicView }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#070a0b] text-center" aria-live="polite">
      <div className="nightfall">
        <Moon className="mx-auto size-32 text-moon" aria-hidden />
        <h1 className="mt-8 font-display text-[11rem] leading-[0.85]">Đêm {v.nightNum}</h1>
        <p className="mt-8 text-5xl text-muted">Đêm xuống, mọi người nhắm mắt.</p>
        <p className="mt-10 font-title text-3xl text-muted">Còn {v.aliveCount} người</p>
      </div>
    </main>
  );
}

function Lobby({ v, code, online }: { v: PublicView; code: string; online: Set<string> }) {
  const sum = lobbySummary(v.seats);
  const [qr, setQr] = useState<string | null>(null);
  const url = typeof window !== 'undefined' ? `${window.location.origin}/werewolf/j/${code}` : '';
  useEffect(() => {
    if (url) QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#0d1214', light: '#ffffff' } }).then(setQr);
  }, [url]);
  return (
    <div className="grid gap-8 lg:grid-cols-[auto_1fr]">
      <div className="rounded-xl bg-white p-5 text-center shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL QR */}
        {qr ? <img src={qr} alt={`Mã QR vào phòng ${code}`} className="size-80" /> : <div className="size-80" />}
      </div>
      <div className="space-y-6">
        <div>
          <p className="font-title text-3xl text-muted">Mã phòng</p>
          <p className="font-display text-[11rem] leading-[0.9] tracking-[0.08em] tabular">{code}</p>
          <p className="mt-2 text-2xl text-muted">Quét mã QR hoặc vào trang chủ và nhập mã.</p>
        </div>
      </div>
      <div className="space-y-4 lg:col-span-2">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-display text-5xl">Người chơi ({sum.total})</p>
          <p className={cx('text-3xl font-semibold', sum.missing ? 'text-warn' : sum.allReady ? 'text-ok' : 'text-muted')}>
            {sum.missing ? `Cần thêm ${sum.missing} người` : sum.allReady ? 'Tất cả đã sẵn sàng!' : `${sum.ready}/${sum.total} sẵn sàng`}
          </p>
        </div>
        <LobbyCards seats={v.seats} online={online} size="xl" />
      </div>
    </div>
  );
}

function DayScreen({ v }: { v: PublicView }) {
  const d = v.day!;
  const vote = d.vote;
  return (
    <div className="space-y-6">
      {d.stage === 'dawn' && <Announcements v={v} big />}
      {v.pending.length > 0 && (
        <p className="text-3xl text-warn">Đang chờ {seatName(v, v.pending[0].seat)} quyết định…</p>
      )}
      <SpeakerBox v={v} big />
      {vote && (
        <div className="rounded-2xl border border-line bg-surface p-8">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-3 font-display text-6xl">
              {vote.kind === 'captain' && <Crown className="size-12 text-moon" aria-hidden />}
              {vote.kind === 'captain' ? 'Bầu Đội Trưởng' : vote.kind === 'confirm' ? `${seatName(v, d.accused)}: Sống hay Chết?` : vote.round > 1 ? 'Bỏ phiếu lại' : 'Bỏ phiếu treo cổ'}
            </h2>
            <Countdown deadline={vote.deadline} paused={vote.pausedRemaining} size="xl" label="Thời gian bỏ phiếu" />
          </div>
          {vote.round > 1 && <p className="mb-4 text-3xl text-muted">Chỉ bầu giữa: {vote.candidates.map((c) => seatName(v, c)).join(', ')}</p>}
          <VoteStatus v={v} big />
          <p className="mt-4 text-2xl text-muted">Phiếu kín — kết quả công bố cùng lúc khi hết giờ.</p>
        </div>
      )}
      {!vote && v.lastVote && v.lastVote.at === `D${v.dayNum}` && (
        <div className={cx('rounded-2xl border border-line bg-surface p-8')}>
          <VoteResult v={v} r={v.lastVote} big />
        </div>
      )}
    </div>
  );
}

function EndScreen({ v }: { v: PublicView }) {
  return (
    <div className="space-y-6">
      <div className="space space-werewolf rounded-[28px] p-10 text-center text-white">
        <Trophy className="mx-auto size-24" aria-hidden />
        <h2 className="mt-4 font-display text-8xl">{v.winner ? WINNER_LABEL[v.winner] : 'Kết thúc'}</h2>
        {v.winners.length > 0 && <p className="mt-4 text-3xl font-semibold">{v.winners.map((id) => seatName(v, id)).join(', ')}</p>}
      </div>
      <ul className="grid grid-cols-2 gap-3 2xl:grid-cols-3">
        {v.seats.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-5 py-4 text-3xl">
            <span className={cx('font-semibold', !s.alive && 'text-muted line-through')}>{s.name}</span>
            <RoleChip role={s.role} className="text-xl" />
          </li>
        ))}
      </ul>
    </div>
  );
}
