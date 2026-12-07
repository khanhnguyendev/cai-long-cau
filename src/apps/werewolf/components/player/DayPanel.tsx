'use client';
import { useState } from 'react';
import { Crown, Gavel, Mic, Sun, VoteIcon } from 'lucide-react';
import type { Action } from '@/apps/werewolf/engine/game';
import type { PlayerView, PublicView } from '@/apps/werewolf/engine/projections';
import type { ActResult } from '@/apps/werewolf/client/useRoom';
import { Alert, Button, Card, Countdown, SeatPicker, cx, useToast } from '@/platform/ui/ui';
import { VoteResult, VoteStatus, seatName } from '@/apps/werewolf/components/shared';

type Act = (a: Action) => Promise<ActResult>;

export function Announcements({ v, big }: { v: PublicView; big?: boolean }) {
  const d = v.day;
  if (!d || !d.announcements.length) return null;
  return (
    <div className={cx('rounded-2xl border border-moon/30 bg-moon/5 p-4', big && 'p-8')}>
      <p className={cx('mb-2 flex items-center gap-2 font-bold text-moon', big ? 'text-3xl' : 'text-sm')}>
        <Sun className={big ? 'size-8' : 'size-4'} aria-hidden /> Trời sáng — Ngày {v.dayNum}
      </p>
      <ul className={cx('space-y-1', big ? 'text-3xl font-semibold' : 'text-base')} aria-live="polite">
        {d.announcements.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ul>
    </div>
  );
}

export function SpeakerBox({ v, me, big }: { v: PublicView; me?: number; big?: boolean }) {
  const sp = v.day?.speaking;
  if (!sp) return null;
  const mine = me !== undefined && sp.current === me;
  const kind = sp.kind === 'intro' ? 'Tự giới thiệu' : sp.kind === 'defense' ? 'Biện hộ' : 'Tranh luận';
  return (
    <div className={cx('rounded-2xl border p-4', mine ? 'border-moon bg-moon/10' : 'border-line bg-surface', big && 'p-8')}>
      <p className={cx('font-semibold text-muted', big ? 'text-2xl' : 'text-sm')}>{kind}</p>
      {sp.current === null ? (
        <p className={cx('font-bold', big ? 'text-4xl' : 'text-xl')}>Đã hết lượt nói.</p>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className={cx('flex items-center gap-2 truncate font-title', big ? 'text-6xl' : 'text-2xl')}>
              <Mic className={cx('shrink-0 text-moon', big ? 'size-12' : 'size-6')} aria-hidden />
              {mine ? 'Đến lượt bạn!' : seatName(v, sp.current)}
            </p>
            {sp.next !== null && <p className={cx('text-muted', big ? 'text-3xl mt-2' : 'text-sm')}>Tiếp theo: {seatName(v, sp.next)}</p>}
          </div>
          <Countdown deadline={sp.deadline} paused={sp.pausedRemaining} vibrate={mine} size={big ? 'xl' : 'md'} label="Thời gian nói" />
        </div>
      )}
    </div>
  );
}

export function DayPanel({ v, act }: { v: PlayerView; act: Act }) {
  const d = v.day!;
  const vote = d.vote;
  const [sel, setSel] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // The ballot you just tapped shows at once; the server's answer replaces it (or puts the old one back).
  const [tapped, setTapped] = useState<{ ballot: PlayerView['myBallot'] } | null>(null);
  const myBallot = tapped ? tapped.ballot : v.myBallot;
  const me = v.me.seatId;
  const eligible = !!vote?.eligible.includes(me);
  const living = v.seats.filter((s) => s.alive);

  const toast = useToast();
  const run = async (a: Action) => {
    setBusy(true);
    setErr(null);
    if (a.type === 'vote_cast') setTapped({ ballot: a.target });
    const r = await act(a);
    setTapped(null);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error ?? 'Lỗi');
      toast(r.error ?? 'Không gửi được, thử lại nhé');
    } else {
      toast(a.type === 'vote_cast' ? 'Đã ghi nhận phiếu của bạn' : a.type === 'judge_signal' ? 'Đã báo quản trò' : 'Đã xác nhận', 'ok');
    }
    return r.ok;
  };

  return (
    <div className="space-y-4">
      {v.myPending.map((pd) => (
        <Card key={pd.id} title={pd.kind === 'hunter' ? 'Bạn là Thợ Săn — hãy bắn một người' : pd.kind === 'captain_successor' ? 'Chọn Đội Trưởng kế nhiệm' : pd.kind === 'scapegoat_choose' ? 'Chọn người được bỏ phiếu ngày mai' : 'Nhận vai của người bị treo cổ?'} className="border-moon/50">
          {pd.kind === 'servant_offer' ? (
            <div className="space-y-2">
              <p className="text-sm text-muted">Bạn có thể lộ diện và nhận vai của {seatName(v, pd.lynched)}.</p>
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => run({ type: 'pending_resolve', id: pd.id, accept: true })}>Nhận vai</Button>
                <Button variant="secondary" onClick={() => run({ type: 'pending_resolve', id: pd.id, accept: false })}>Bỏ qua</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <SeatPicker
                seats={living}
                selected={sel}
                max={pd.kind === 'scapegoat_choose' ? 20 : 1}
                onToggle={(id) => setSel((s) => (pd.kind === 'scapegoat_choose' ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]))}
                disabled={(s) => s.id === me}
              />
              <Button
                className="w-full"
                loading={busy}
                disabled={pd.kind !== 'scapegoat_choose' && !sel.length}
                onClick={async () => {
                  if (await run(pd.kind === 'scapegoat_choose' ? { type: 'pending_resolve', id: pd.id, targets: sel } : { type: 'pending_resolve', id: pd.id, target: sel[0] })) setSel([]);
                }}
              >
                Xác nhận
              </Button>
            </div>
          )}
        </Card>
      ))}

      {d.stage === 'dawn' && <Announcements v={v} />}
      {v.pending.length > 0 && !v.myPending.length && <Alert kind="info">Đang chờ {seatName(v, v.pending[0].seat)} quyết định…</Alert>}

      <SpeakerBox v={v} me={me} />

      {vote && (
        <Card
          title={
            <span className="flex items-center gap-2">
              {vote.kind === 'captain' ? <Crown className="size-5 text-moon" aria-hidden /> : <VoteIcon className="size-5" aria-hidden />}
              {vote.kind === 'captain' ? 'Bầu Đội Trưởng' : vote.kind === 'confirm' ? `Xác nhận: ${seatName(v, d.accused)} sống hay chết?` : vote.round > 1 ? 'Bỏ phiếu lại' : 'Bỏ phiếu treo cổ'}
            </span>
          }
          action={<Countdown deadline={vote.deadline} paused={vote.pausedRemaining} vibrate={eligible && myBallot === null} size="sm" label="Thời gian bỏ phiếu" />}
        >
          {!v.me.alive ? (
            <p className="text-muted">Người đã chết không được bỏ phiếu.</p>
          ) : v.me.lostVote ? (
            <Alert kind="warn">Bạn là Thằng Ngốc đã lật bài — bạn không còn quyền bỏ phiếu.</Alert>
          ) : !eligible ? (
            <p className="text-muted">Bạn không được bỏ phiếu lượt này.</p>
          ) : vote.kind === 'confirm' ? (
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" variant={myBallot === 'live' ? 'success' : 'secondary'} onClick={() => run({ type: 'vote_cast', target: 'live' })}>Sống</Button>
              <Button size="lg" variant={myBallot === 'die' ? 'danger' : 'secondary'} onClick={() => run({ type: 'vote_cast', target: 'die' })}>Chết</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                {v.settings.publicVote ? 'Hết giờ sẽ công bố ai bầu ai.' : 'Phiếu kín — chỉ công bố khi hết giờ.'} {myBallot !== null ? `Bạn đang chọn: ${myBallot === 'blank' ? 'phiếu trắng' : seatName(v, myBallot as number)} (có thể đổi).` : 'Chưa bỏ phiếu = phiếu trắng.'}
              </p>
              <SeatPicker
                seats={living.filter((s) => vote.candidates.includes(s.id))}
                selected={typeof myBallot === 'number' ? [myBallot] : []}
                onToggle={(id) => run({ type: 'vote_cast', target: id })}
              />
              {vote.allowBlank && (
                <Button variant={myBallot === 'blank' ? 'primary' : 'secondary'} className="w-full" onClick={() => run({ type: 'vote_cast', target: 'blank' })}>
                  Phiếu trắng
                </Button>
              )}
            </div>
          )}
          <div className="mt-4">
            <VoteStatus v={v} />
          </div>
        </Card>
      )}

      {!vote && v.lastVote && v.lastVote.at === `D${v.dayNum}` && (
        <Card title="Kết quả bỏ phiếu">
          <VoteResult v={v} r={v.lastVote} />
        </Card>
      )}

      {v.me.canJudge && (
        <Button variant="secondary" className="w-full" icon={<Gavel className="size-5" aria-hidden />} onClick={() => run({ type: 'judge_signal' })}>
          Thẩm Phán: yêu cầu thêm một lượt bỏ phiếu (bí mật)
        </Button>
      )}
      {err && <Alert kind="error">{err}</Alert>}
    </div>
  );
}
