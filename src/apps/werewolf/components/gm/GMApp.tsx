'use client';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { Bot, BookOpen, Gamepad2, RotateCcw, ScrollText, Settings2, Trophy, Users, WifiOff } from 'lucide-react';
import { useRoom, useTicker, type ActResult } from '@/apps/werewolf/client/useRoom';
import { useWakeLock } from '@/platform/client/wakeLock';
import type { Action } from '@/apps/werewolf/engine/game';
import { WINNER_LABEL } from '@/apps/werewolf/engine/win';
import { Alert, Button, Card, Spinner, ToastProvider, cx, useConfirm, useToast } from '@/platform/ui/ui';
import { Notes } from '@/apps/werewolf/components/Notes';
import { DeadChat } from '@/apps/werewolf/components/player/DeadChat';
import { Lobby } from './Lobby';
import { NightControl } from './NightControl';
import { DayControl } from './DayControl';
import { SettingsPanel } from './SettingsPanel';
import { RecapsPanel } from './RecapsPanel';
import { PlayersPanel } from './PlayersPanel';

/** Short confirmation toasts for GM actions whose effect may not be obvious on the GM's own screen. */
const OK_TOAST: Partial<Record<string, string>> = {
  deal: 'Đã chia bài',
  start_day: 'Trời sáng',
  start_night: 'Màn đêm buông xuống',
  speak_start: 'Bắt đầu lượt nói',
  speaker_timer: 'Đã bắt đầu tính giờ',
  speaker_next: 'Chuyển người tiếp theo',
  timer_pause: 'Đã tạm dừng',
  timer_resume: 'Tiếp tục tính giờ',
  timer_add: 'Đã cộng thêm giờ',
  defense_end: 'Kết thúc biện hộ',
  vote_start: 'Đã mở bỏ phiếu',
  vote_close: 'Đã công bố kết quả',
  vote_cast: 'Đã bỏ phiếu hộ',
  pending_resolve: 'Đã xác nhận',
  night_submit: 'Đã ghi nhận',
  night_skip: 'Đã bỏ qua bước này',
  gm_kill: 'Đã cập nhật',
  demo_bots: 'Bot đã hành động',
  restart: 'Đã tạo ván mới',
};

export type GmAct = (a: Action | { type: 'demo_bots' }, opts?: { silent?: boolean }) => Promise<ActResult>;
type Tab = 'control' | 'players' | 'recaps' | 'notes' | 'settings';

export default function GMApp({ code }: { code: string }) {
  return (
    <ToastProvider>
      <GM code={code} />
    </ToastProvider>
  );
}

function GM({ code }: { code: string }) {
  const ask = useConfirm();
  const { view, error, act: rawAct, presence, connected, chatPing } = useRoom(code, 'gm', null);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('control');
  const g = view?.as === 'gm' ? view.gm : null;
  const s = g?.state;
  useTicker(code, 'gm', g?.nextDeadline ?? null, s?.phase === 'night' && s.settings.nightMode === 'auto', !!g);
  // the GM's phone drives timers and must not sleep in the middle of a game
  useWakeLock(!!s && s.phase !== 'end');

  const act: GmAct = useCallback(
    async (a, opts) => {
      const r = await rawAct(a);
      if (!opts?.silent) {
        if (r.error) toast(r.error);
        else if (r.warnings?.length) toast(r.warnings.join(' '));
        else if (r.ok && OK_TOAST[a.type]) toast(OK_TOAST[a.type]!, 'ok');
      }
      return r;
    },
    [rawAct, toast],
  );

  if (error && !g) {
    return (
      <main className="safe-pad mx-auto max-w-lg pt-10">
        <Alert kind="error">{error.message}</Alert>
        <Link href="/" className="mt-4 block text-center font-semibold text-moon underline">Về trang chủ</Link>
      </main>
    );
  }
  if (!g || !s || view?.as !== 'gm') return <Spinner label="Đang mở phòng" />;
  const isDemo = view.isDemo;

  const tabs: { id: Tab; label: string; Icon: typeof Users }[] = [
    { id: 'control', label: 'Điều khiển', Icon: Gamepad2 },
    { id: 'players', label: 'Người chơi', Icon: Users },
    { id: 'recaps', label: 'Tóm tắt', Icon: ScrollText },
    { id: 'notes', label: 'Ghi chú', Icon: BookOpen },
    { id: 'settings', label: 'Cài đặt', Icon: Settings2 },
  ];
  const phase = s.phase === 'lobby' ? 'Phòng chờ' : s.phase === 'night' ? `Đêm ${s.nightNum}` : s.phase === 'day' ? `Ngày ${s.dayNum}` : 'Kết thúc';

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-bg px-4 py-3">
        <div>
          <p className="font-title text-xl leading-tight">Quản trò · {phase}</p>
          <p className="text-xs text-muted">
            Phòng <b className="tracking-widest text-fg">{code}</b> · {s.settings.nightMode === 'auto' ? 'đêm tự động' : 'đêm thủ công'} · còn {s.seats.filter((p) => p.alive).length}/{s.seats.length}
            {isDemo && <span className="ml-1 text-warn">· phòng thử</span>}
          </p>
        </div>
        {!connected && <span className="flex items-center gap-1 text-xs text-warn"><WifiOff className="size-4" aria-hidden />Mất kết nối</span>}
      </header>

      <main key={tab} className="tab-in flex-1 space-y-4 px-4 py-4 pb-28">
        {tab === 'control' && (
          <>
            {s.phase === 'lobby' && <Lobby g={g} act={act} code={code} presence={presence} />}
            {s.phase === 'night' && <NightControl g={g} act={act} isDemo={isDemo} presence={presence} />}
            {s.phase === 'day' && <DayControl g={g} act={act} presence={presence} isDemo={isDemo} />}
            {s.phase === 'end' && (
              <Card title={<span className="flex items-center gap-2"><Trophy className="size-5 text-moon" aria-hidden />{s.winner ? WINNER_LABEL[s.winner] : 'Kết thúc'}</span>}>
                <p className="mb-3 text-sm text-muted">Mở tab Tóm tắt để chiếu bản tóm tắt cả ván lên TV.</p>
                <Button variant="secondary" className="w-full" icon={<RotateCcw className="size-5" aria-hidden />} onClick={async () => (await ask({ title: 'Chơi ván mới với cùng người chơi?', confirmLabel: 'Ván mới' })) && act({ type: 'restart' })}>
                  Ván mới
                </Button>
              </Card>
            )}
            {isDemo && s.phase === 'day' && (
              <Button variant="ghost" className="w-full" icon={<Bot className="size-5" aria-hidden />} onClick={() => act({ type: 'demo_bots' })}>
                Bot xử lý việc đang chờ
              </Button>
            )}
          </>
        )}
        {tab === 'players' && <PlayersPanel g={g} code={code} presence={presence} isDemo={isDemo} />}
        {tab === 'recaps' && <RecapsPanel g={g} act={act} />}
        {tab === 'notes' && (
          <>
            <Card title="Ghi chú riêng">
              <Notes code={code} as="gm" seat={null} seats={s.seats} />
            </Card>
            <Card title="Lịch sử (đầy đủ)">
              <ol className="max-h-[60vh] space-y-1 overflow-y-auto text-sm">
                {[...s.log].reverse().map((e, i) => (
                  <li key={i} className={cx('flex gap-2', e.vis === 'gm' && 'text-moon/90')}>
                    <span className="tabular w-8 shrink-0 text-muted">{e.at}</span>
                    <span>{e.text}</span>
                  </li>
                ))}
              </ol>
            </Card>
            {s.seats.some((p) => !p.alive) && (
              <Card title="Kênh người chết (chỉ xem)">
                <DeadChat code={code} as="gm" seat={null} ping={chatPing} canWrite={false} />
              </Card>
            )}
          </>
        )}
        {tab === 'settings' && <SettingsPanel st={s.settings} act={act} phase={s.phase} />}
      </main>

      <nav className="safe-pad fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-2xl grid-cols-5 border-t border-line bg-bg" aria-label="Điều hướng quản trò">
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
