'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Check, Hand, IdCard, MessageCircle, NotebookPen, Skull, Swords, Trophy, WifiOff } from 'lucide-react';
import { api } from '@/platform/client/api';
import { useAudioUnlock } from '@/platform/client/chime';
import { useWakeLock } from '@/platform/client/wakeLock';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { useRoom } from '@/apps/werewolf/client/useRoom';
import { WINNER_LABEL } from '@/apps/werewolf/engine/win';
import { Alert, Button, Card, Field, Spinner, ToastProvider, cx, inputCls } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { PublicLog, RecapCard, phaseTitle } from '@/apps/werewolf/components/shared';
import { Notes } from '@/apps/werewolf/components/Notes';
import { RoleCard } from './RoleCard';
import { NightPrompt, Sleeping } from './NightPrompt';
import { Announcements, DayPanel } from './DayPanel';
import { DeadChat } from './DeadChat';
import { LobbyCards, lobbySummary } from '@/apps/werewolf/components/LobbyCards';
import type { PlayerView } from '@/apps/werewolf/engine/projections';
import type { Action } from '@/apps/werewolf/engine/game';

type Tab = 'game' | 'role' | 'notes' | 'log' | 'chat';

export default function PlayerApp({ code }: { code: string }) {
  return (
    <ToastProvider>
      <Player code={code} />
    </ToastProvider>
  );
}

function Player({ code }: { code: string }) {
  // iPhone cannot vibrate: the speaking-turn chime needs audio unlocked by a first tap.
  useAudioUnlock();
  const sp = useSearchParams();
  const demoSeat = sp.get('as') !== null ? Number(sp.get('as')) : null;
  const { view, error, act, refresh, connected, chatPing, online } = useRoom(code, 'player', demoSeat);
  const [tab, setTab] = useState<Tab>('game');
  const [name, setName] = useState('');
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const lastPrompt = useRef<string | null>(null);

  const v = view?.as === 'player' ? view.player : null;
  // a phone that dims and locks mid-game misses its turn (no realtime, no chime): keep it on
  useWakeLock(!!v && v.phase !== 'end');

  // vibrate when it's my turn at night / I must decide
  useEffect(() => {
    const key = v?.prompt ? `${v.nightNum}-${v.prompt.step}` : v?.myPending.length ? `p-${v.myPending[0].id}` : null;
    if (key && key !== lastPrompt.current && 'vibrate' in navigator) navigator.vibrate?.([300, 120, 300]);
    lastPrompt.current = key;
  }, [v?.prompt, v?.myPending, v?.nightNum]);

  if (!view && !error) return <Spinner label="Đang vào phòng" />;

  if (error && !v) {
    if (error.status === 403) {
      return (
        <main className="safe-pad mx-auto max-w-lg pt-10">
          <Card title={`Vào phòng ${code}`}>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setJoining(true);
                setJoinErr(null);
                try {
                  await ensureSession();
                  await api(`/api/werewolf/rooms/${code}/join`, { method: 'POST', body: { as: 'player', name } });
                  await refresh();
                } catch (e2) {
                  setJoinErr(e2 instanceof Error ? e2.message : 'Lỗi');
                } finally {
                  setJoining(false);
                }
              }}
            >
              <Field id="name" label="Tên của bạn" hint="Tên này hiện trên màn hình chung.">
                <input id="name" className={inputCls} value={name} maxLength={24} autoComplete="nickname" onChange={(e) => setName(e.target.value)} required />
              </Field>
              {joinErr && <Alert kind="error">{joinErr}</Alert>}
              <Button type="submit" className="w-full" size="lg" loading={joining}>
                Vào phòng
              </Button>
              <p className="text-center text-sm text-muted">
                Đổi thiết bị giữa ván? <Link className="font-semibold text-moon underline" href="/werewolf/rejoin">Nhập mã vào lại</Link>
              </p>
            </form>
          </Card>
        </main>
      );
    }
    return (
      <main className="safe-pad mx-auto max-w-lg pt-10">
        <Alert kind="error">{error.message}</Alert>
        <Link href="/" className="mt-4 block text-center font-semibold text-moon underline">Về trang chủ</Link>
      </main>
    );
  }
  if (!v || view?.as !== 'player') return <Spinner label="Đang vào phòng" />;

  const dead = !v.me.alive && v.phase !== 'lobby';
  const tabs: { id: Tab; label: string; Icon: typeof Swords }[] = [
    { id: 'game', label: 'Ván', Icon: Swords },
    { id: 'role', label: 'Vai', Icon: IdCard },
    { id: 'notes', label: 'Ghi chú', Icon: NotebookPen },
    { id: 'log', label: 'Nhật ký', Icon: BookOpen },
    ...(dead ? [{ id: 'chat' as Tab, label: 'Người chết', Icon: MessageCircle }] : []),
  ];
  const night = v.phase === 'night';

  return (
    <div className={cx('mx-auto flex min-h-dvh max-w-lg flex-col transition-colors duration-700', night ? 'bg-black' : 'bg-bg')}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-bg px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-title text-xl leading-tight">{v.me.name}{view.demo && <span className="ml-2 text-xs text-warn">(thử)</span>}</p>
          <p className="text-xs text-muted">Phòng {view.code} · {phaseTitle(v)} · còn {v.aliveCount} người</p>
        </div>
        <div className="flex items-center gap-2">
          {!connected && <span className="flex items-center gap-1 text-xs text-warn"><WifiOff className="size-4" aria-hidden />Mất kết nối</span>}
          {dead && <span className="flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-xs font-semibold text-muted"><Skull className="size-4" aria-hidden />Đã chết</span>}
        </div>
      </header>

      <main key={tab} className="tab-in flex-1 space-y-4 px-4 py-4 pb-28">
        {tab === 'game' && (
          <>
            {v.recaps.map((r) => (
              <RecapCard key={r.key} recap={r} />
            ))}
            {dead && <Alert kind="info">Bạn đã chết. Bạn chỉ xem được thông tin công khai và không được nói hay bỏ phiếu.</Alert>}
            {v.phase === 'lobby' && <PlayerLobby v={v} online={online} act={act} />}
            {night && (v.prompt && !dead ? <NightPrompt key={`${v.nightNum}-${v.prompt.step}`} v={v} act={act} /> : <Sleeping v={v} />)}
            {night && v.settings.nightMode === 'manual' && !dead && <p className="text-center text-sm text-muted">Quản trò đang gọi từng vai. Hãy nghe và làm theo.</p>}
            {v.phase === 'day' && v.day && (dead ? <><Announcements v={v} /><DeadPending v={v} act={act} /></> : <DayPanel v={v} act={act} />)}
            {v.phase === 'end' && (
              <Card title={<span className="flex items-center gap-2"><Trophy className="size-5 text-moon" aria-hidden />{v.winner ? WINNER_LABEL[v.winner] : 'Kết thúc'}</span>}>
                <p className="mb-3 font-semibold">{v.winners.includes(v.me.seatId) ? 'Bạn đã thắng!' : 'Bạn đã thua.'}</p>
                <ul className="space-y-1.5">
                  {v.seats.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <span className={cx(!s.alive && 'text-muted line-through')}>{s.name}</span>
                      <RoleChip role={v.allRoles?.[s.id] ?? s.role} />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {dead && v.allRoles && v.phase !== 'end' && (
              <Card title="Vai trò của mọi người (quản trò cho phép)">
                <ul className="space-y-1.5">
                  {v.seats.map((s) => (
                    <li key={s.id} className="flex items-center justify-between"><span>{s.name}</span><RoleChip role={v.allRoles![s.id]} /></li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
        {tab === 'role' && (
          <div className="space-y-4">
            <RoleCard v={v} />
            {v.notes.length > 0 && (
              <Card title="Thông tin riêng của bạn">
                <ul className="space-y-1.5 text-sm">
                  {v.notes.map((n, i) => (
                    <li key={i}><span className="mr-2 font-semibold text-muted">{n.at}</span>{n.text}</li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
        {tab === 'notes' && <Notes code={code} as="player" seat={view.demo ? view.seat : null} seats={v.seats} />}
        {tab === 'log' && <Card title="Nhật ký công khai"><PublicLog v={v} limit={80} className="-mx-1 max-h-[calc(100dvh-14rem)] px-1" /></Card>}
        {tab === 'chat' && dead && (
          <Card title="Kênh người chết">
            <DeadChat code={code} as="player" seat={view.demo ? view.seat : null} ping={chatPing} canWrite />
          </Card>
        )}
      </main>

      <nav className="safe-pad fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-lg border-t border-line bg-bg" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label="Điều hướng">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cx('flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 border-t-2 text-xs font-semibold transition-colors duration-150', tab === t.id ? 'border-primary text-fg [&>svg]:-translate-y-0.5 [&>svg]:text-primary' : 'border-transparent text-muted hover:text-fg')}
          >
            <t.Icon className="size-5 transition-transform duration-200" aria-hidden />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Dead hunters / captains still have to decide. */
function DeadPending({ v, act }: { v: import('@/apps/werewolf/engine/projections').PlayerView; act: Parameters<typeof DayPanel>[0]['act'] }) {
  if (!v.myPending.length) return null;
  return <DayPanel v={{ ...v, day: { ...v.day!, vote: null, speaking: null, stage: 'result' } }} act={act} />;
}

function PlayerLobby({ v, online, act }: { v: PlayerView; online: Set<string>; act: (a: Action) => Promise<unknown> }) {
  // Ready flips the moment you tap (button, your card, the count); the server's answer settles it.
  const [want, setWant] = useState<boolean | null>(null);
  const seats = want === null ? v.seats : v.seats.map((s) => (s.id === v.me.seatId ? { ...s, ready: want } : s));
  const ready = !!seats.find((s) => s.id === v.me.seatId)?.ready;
  const sum = lobbySummary(seats);
  const toggle = async () => {
    if (want !== null) return;
    setWant(!ready);
    try {
      if (!ready) navigator.vibrate?.(30);
      await act({ type: 'set_ready', ready: !ready });
    } finally {
      setWant(null);
    }
  };
  return (
    <div className="space-y-4">
      <Button
        size="xl"
        variant={ready ? 'success' : 'primary'}
        className="w-full"
        aria-pressed={ready}
        icon={ready ? <Check className="size-6" aria-hidden /> : <Hand className="size-6" aria-hidden />}
        onClick={() => void toggle()}
      >
        {ready ? 'Đã sẵn sàng' : 'Sẵn sàng'}
      </Button>
      <p className="-mt-2 text-center text-sm text-muted">{ready ? 'Bấm lại nếu bạn cần thêm thời gian.' : 'Bấm khi bạn đã ngồi vào chỗ và sẵn sàng chơi.'}</p>
      <section aria-labelledby="lobby-h" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="lobby-h" className="font-bold">Người chơi ({sum.total})</h2>
          <p className={cx('text-sm font-semibold', sum.missing ? 'text-warn' : sum.allReady ? 'text-ok' : 'text-muted')} aria-live="polite">
            {sum.missing ? `Cần thêm ${sum.missing} người` : sum.allReady ? 'Tất cả đã sẵn sàng' : `${sum.ready}/${sum.total} sẵn sàng`}
          </p>
        </div>
        <LobbyCards seats={seats} online={online} meId={v.me.seatId} />
        <p className="text-center text-sm text-muted">Quản trò sẽ chia bài khi mọi người sẵn sàng.</p>
      </section>
    </div>
  );
}
