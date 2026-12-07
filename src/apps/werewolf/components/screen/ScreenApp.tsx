'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '@/platform/client/api';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { useRoom, useTicker } from '@/apps/werewolf/client/useRoom';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { Alert, Spinner, cx } from '@/platform/ui/ui';
import { PublicLog, RecapCard } from '@/apps/werewolf/components/shared';
import { LobbyCards, lobbySummary } from '@/apps/werewolf/components/LobbyCards';
import { FitTable } from './TvTable';
import { Spotlight } from './Spotlight';
import { DawnStage, EndStage, LiveBar, NightStage, PendingStage, ResultStage, SpeakerStage, VoteStage } from './stages';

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
  if (!v) return <Spinner label="Đang kết nối màn hình" />;

  const bar = <LiveBar v={v} code={code} online={online} connected={connected} dim={v.phase === 'night'} />;

  if (v.phase === 'lobby') {
    return (
      <div className="flex min-h-dvh flex-col gap-8 p-6 xl:p-10">
        {bar}
        <Lobby v={v} code={code} online={online} />
      </div>
    );
  }

  if (v.phase === 'night') {
    return (
      <div className="flex h-dvh flex-col bg-[#05040b] p-6 xl:p-10">
        {bar}
        <NightStage v={v} />
        <Spotlight v={v} />
      </div>
    );
  }

  // In game the TV is a fixed, non-scrolling board: stage + log on the left, the table fills the right.
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-6 xl:h-dvh xl:p-10">
      {bar}
      <div key={v.phase} className="tv-focus grid min-h-0 flex-1 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="flex min-h-0 min-w-0 flex-col gap-6">
          <div className="flex min-h-0 flex-initial flex-col gap-6 overflow-y-auto pb-2 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]">
            {v.recaps.map((r) => (
              <RecapCard key={r.key} recap={r} big />
            ))}
            {v.phase === 'day' && <DayStage v={v} />}
            {v.phase === 'end' && <EndStage v={v} />}
          </div>
          <div className="flex min-h-[32%] flex-1 flex-col rounded-[28px] border border-line bg-surface/70 p-6">
            <h2 className="mb-3 border-b border-line pb-2 font-title text-3xl">Nhật ký</h2>
            <PublicLog v={v} big limit={60} className="min-h-0 flex-1 pr-2 pt-2 [mask-image:linear-gradient(to_bottom,transparent,black_1.5rem)]" />
          </div>
        </section>
        <FitTable v={v} online={online} />
      </div>
      <Spotlight v={v} />
    </div>
  );
}

function DayStage({ v }: { v: PublicView }) {
  const d = v.day!;
  const showResult = !d.vote && v.lastVote && v.lastVote.at === `D${v.dayNum}`;
  return (
    <div className="flex flex-col gap-6">
      {d.stage === 'dawn' && <DawnStage v={v} />}
      <PendingStage v={v} />
      {d.vote ? <VoteStage v={v} /> : <SpeakerStage v={v} />}
      {showResult && <ResultStage v={v} />}
    </div>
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
    <div className="grid gap-10 lg:grid-cols-[auto_1fr]">
      <div className="tv-focus rounded-[28px] bg-white p-5 text-center shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL QR */}
        {qr ? <img src={qr} alt={`Mã QR vào phòng ${code}`} className="size-80" /> : <div className="size-80" />}
      </div>
      <div className="flex flex-col justify-center gap-2">
        <p className="font-title text-3xl text-muted">Mã phòng</p>
        <p className="font-display text-[10rem] leading-[0.9] tracking-[0.08em] tabular">{code}</p>
        <p className="mt-2 text-2xl text-muted">Quét mã QR hoặc vào trang chủ và nhập mã.</p>
      </div>
      <div className="space-y-4 lg:col-span-2">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-display text-5xl">Người chơi ({sum.total})</p>
          <p key={`${sum.ready}-${sum.total}`} className={cx('tv-pop text-3xl font-semibold', sum.missing ? 'text-warn' : sum.allReady ? 'text-ok' : 'text-muted')}>
            {sum.missing ? `Cần thêm ${sum.missing} người` : sum.allReady ? 'Tất cả đã sẵn sàng!' : `${sum.ready}/${sum.total} sẵn sàng`}
          </p>
        </div>
        <LobbyCards seats={v.seats} online={online} size="xl" />
      </div>
    </div>
  );
}
