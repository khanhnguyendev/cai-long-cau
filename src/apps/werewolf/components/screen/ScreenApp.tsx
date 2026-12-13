'use client';
import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '@/platform/client/api';
import { qrDataUrl } from '@/platform/client/qr';
import { useWakeLock } from '@/platform/client/wakeLock';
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
  // an iPad on a stand would otherwise dim after a minute or two
  useWakeLock(!!v);

  if (regErr || (error && !v)) return <main className="p-10"><Alert kind="error">{regErr ?? error?.message}</Alert></main>;
  if (!v) return <Spinner label="Đang kết nối màn hình" />;

  const bar = <LiveBar v={v} code={code} online={online} connected={connected} dim={v.phase === 'night'} />;

  if (v.phase === 'lobby') {
    return (
      <div className="flex min-h-dvh flex-col gap-6 p-4 sm:gap-8 sm:p-6 xl:p-10">
        {bar}
        <Lobby v={v} code={code} online={online} />
      </div>
    );
  }

  if (v.phase === 'night') {
    return (
      <div className="flex min-h-dvh flex-col bg-[#05040b] p-4 sm:p-6 lg:h-dvh xl:p-10">
        {bar}
        <NightStage v={v} />
        <Spotlight v={v} />
      </div>
    );
  }

  // From lg up (iPad landscape, TV) the screen is a fixed, non-scrolling board: stage + log on the
  // left, the table fills the right. Narrower (phones, iPad portrait) it scrolls: stage, table, log.
  return (
    <div className="flex min-h-dvh flex-col gap-4 overflow-x-clip p-4 sm:gap-6 sm:p-6 lg:h-dvh xl:p-10">
      {bar}
      <div key={v.phase} className="tv-focus flex min-h-0 flex-1 flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:gap-8">
        <section className="contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col lg:gap-6">
          <div className="order-1 flex flex-col gap-4 sm:gap-6 lg:min-h-0 lg:flex-initial lg:overflow-y-auto lg:pb-2 lg:[mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]">
            {v.recaps.map((r) => (
              <RecapCard key={r.key} recap={r} big />
            ))}
            {v.phase === 'day' && <DayStage v={v} />}
            {v.phase === 'end' && <EndStage v={v} />}
          </div>
          <div className="order-3 flex h-[70dvh] min-h-80 flex-col rounded-3xl border border-line bg-surface/70 p-4 sm:p-6 lg:h-auto lg:min-h-[32%] lg:flex-1 xl:rounded-[28px]">
            <h2 className="mb-3 border-b border-line pb-2 font-title text-2xl xl:text-3xl">Nhật ký</h2>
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
    <div className="flex flex-col gap-4 sm:gap-6">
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
    if (url) void qrDataUrl(url, 480).then(setQr);
  }, [url]);
  return (
    <div className="grid gap-6 sm:gap-10 md:grid-cols-[auto_1fr]">
      <div className="tv-focus mx-auto rounded-3xl bg-white p-3 text-center shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)] sm:p-5 xl:rounded-[28px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL QR */}
        {qr ? <img src={qr} alt={`Mã QR vào phòng ${code}`} className="size-56 sm:size-72 xl:size-80" /> : <div className="size-56 sm:size-72 xl:size-80" />}
      </div>
      <div className="flex flex-col justify-center gap-1 text-center sm:gap-2 md:text-left">
        <p className="font-title text-xl text-muted xl:text-3xl">Mã phòng</p>
        <p className="font-display text-[min(17vw,10rem)] leading-[0.9] tracking-[0.08em] tabular md:text-[min(11vw,10rem)]">{code}</p>
        {v.locked ? (
          <p className="mt-2 inline-flex items-center justify-center gap-2 text-base font-semibold text-warn sm:text-xl md:justify-start xl:text-2xl">
            <Lock className="size-5 xl:size-7" aria-hidden /> Quản trò đã khóa phòng, không nhận thêm người.
          </p>
        ) : (
          <p className="mt-2 text-base text-muted sm:text-xl xl:text-2xl">Quét mã QR hoặc vào trang chủ và nhập mã.</p>
        )}
      </div>
      <div className="space-y-4 md:col-span-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-display text-3xl sm:text-4xl xl:text-5xl">Người chơi ({sum.total})</p>
          <p key={`${sum.ready}-${sum.total}`} className={cx('tv-pop text-lg font-semibold sm:text-2xl xl:text-3xl', sum.missing ? 'text-warn' : sum.allReady ? 'text-ok' : 'text-muted')}>
            {sum.missing ? `Cần thêm ${sum.missing} người` : sum.allReady ? 'Tất cả đã sẵn sàng!' : `${sum.ready}/${sum.total} sẵn sàng`}
          </p>
        </div>
        <LobbyCards seats={v.seats} online={online} size="xl" />
      </div>
    </div>
  );
}
