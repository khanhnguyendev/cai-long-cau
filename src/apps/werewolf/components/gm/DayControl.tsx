'use client';
import { useState } from 'react';
import { Bot, Check, Crown, Moon, Pause, Play, Plus, SkipForward, Timer, VoteIcon } from 'lucide-react';
import type { GMView } from '@/apps/werewolf/engine/projections';
import { projectPublic } from '@/apps/werewolf/engine/projections';
import { roleName } from '@/apps/werewolf/engine/roles';
import { Alert, Button, Card, Countdown, OfflineDot, SeatPicker, SwitchRow, cx, useConfirm } from '@/platform/ui/ui';
import { VoteResult, seatName } from '@/apps/werewolf/components/shared';
import type { GmAct } from './GMApp';
import { phoneOf, type Presence } from '@/apps/werewolf/client/useRoom';

export function DayControl({ g, act, presence, isDemo }: { g: GMView; act: GmAct; presence: Presence; isDemo: boolean }) {
  const ask = useConfirm();
  const s = g.state;
  const d = s.day!;
  const pub = projectPublic(s, 'screen', g.serverNow);
  const sp = d.speaking;
  const vote = d.vote;
  const [autoSpeak, setAutoSpeak] = useState(s.settings.speakingAuto);
  const [pendingSel, setPendingSel] = useState<Record<string, number[]>>({});
  const [proxySeat, setProxySeat] = useState<number | null>(null);
  const living = s.seats.filter((p) => p.alive).map((p) => ({ id: p.id, name: p.name, alive: true, captain: s.captain === p.id }));
  const phone = (id: number) => phoneOf(presence, id, s.seats.find((p) => p.id === id)?.bot);

  return (
    <div className="space-y-4">
      {d.announcements.length > 0 && d.stage === 'dawn' && (
        <Card title={`Sáng ngày ${s.dayNum}`}>
          <ul className="space-y-1">
            {d.announcements.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </Card>
      )}

      {s.pending.map((pd) => (
        <Card key={pd.id} title={`Chờ ${seatName(pub, pd.seat)}: ${pd.kind === 'hunter' ? 'Thợ Săn bắn' : pd.kind === 'captain_successor' ? 'chọn Đội Trưởng mới' : pd.kind === 'scapegoat_choose' ? 'chọn người được bỏ phiếu' : 'Người Hầu nhận vai?'}`} className="border-moon/50">
          <p className="mb-2 text-sm text-muted">Người chơi tự chọn trên điện thoại, hoặc quản trò làm thay.</p>
          {pd.kind === 'servant_offer' ? (
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => act({ type: 'pending_resolve', id: pd.id, accept: true })}>Nhận vai</Button>
              <Button variant="secondary" onClick={() => act({ type: 'pending_resolve', id: pd.id, accept: false })}>Bỏ qua</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <SeatPicker
                seats={living.filter((p) => p.id !== pd.seat)}
                selected={pendingSel[pd.id] ?? []}
                max={pd.kind === 'scapegoat_choose' ? 20 : 1}
                onToggle={(id) =>
                  setPendingSel((m) => {
                    const cur = m[pd.id] ?? [];
                    return { ...m, [pd.id]: pd.kind === 'scapegoat_choose' ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id] };
                  })
                }
              />
              <Button
                className="w-full"
                disabled={pd.kind !== 'scapegoat_choose' && !(pendingSel[pd.id] ?? []).length}
                onClick={() =>
                  act(pd.kind === 'scapegoat_choose' ? { type: 'pending_resolve', id: pd.id, targets: pendingSel[pd.id] ?? [] } : { type: 'pending_resolve', id: pd.id, target: (pendingSel[pd.id] ?? [])[0] })
                }
              >
                Xác nhận thay
              </Button>
            </div>
          )}
        </Card>
      ))}

      {d.stage === 'dawn' && (
        <Button size="lg" className="w-full" disabled={s.pending.length > 0} icon={<Play className="size-5" aria-hidden />} onClick={() => act({ type: 'start_day' })}>
          {s.settings.captainEnabled && s.captain === null ? 'Bắt đầu bầu Đội Trưởng' : 'Bắt đầu ngày'}
        </Button>
      )}

      {/* speaking */}
      {(d.stage === 'discussion' || d.stage === 'defense' || d.stage === 'result') && !vote && (
        <Card title={<span className="flex items-center gap-2"><Timer className="size-5" aria-hidden />Lượt nói</span>}>
          {sp ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted">{sp.kind === 'intro' ? 'Tự giới thiệu' : sp.kind === 'defense' ? 'Biện hộ' : 'Tranh luận'} {sp.auto ? '· tự động' : '· thủ công'}</p>
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-2xl font-title">
                    <span className="truncate">{sp.current !== null ? seatName(pub, sp.current) : 'Đã hết lượt'}</span>
                    {sp.current !== null && <OfflineDot {...phone(sp.current)} />}
                  </p>
                  {sp.current !== null && sp.order[sp.idx + 1] !== undefined && (
                    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                      Tiếp: {seatName(pub, sp.order[sp.idx + 1])} <OfflineDot {...phone(sp.order[sp.idx + 1])} />
                    </p>
                  )}
                </div>
                {!sp.finished && <Countdown deadline={sp.deadline} paused={sp.pausedRemaining} size="md" />}
              </div>
              {sp.finished && sp.current !== null && (
                <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-ok/40 bg-ok/10 p-3">
                  <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                    <Check className="size-5 shrink-0 text-ok" aria-hidden />
                    <span className="min-w-0">{seatName(pub, sp.current)} đã nói xong</span>
                  </p>
                  <Button size="sm" icon={<SkipForward className="size-4" aria-hidden />} onClick={() => act({ type: 'speaker_next' })}>
                    Người tiếp
                  </Button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {sp.deadline === null && sp.pausedRemaining === null && sp.current !== null && !sp.finished && (
                  <Button icon={<Play className="size-5" aria-hidden />} onClick={() => act({ type: 'speaker_timer' })}>Bắt đầu giờ</Button>
                )}
                {sp.deadline !== null && <Button variant="secondary" icon={<Pause className="size-5" aria-hidden />} onClick={() => act({ type: 'timer_pause' })}>Tạm dừng</Button>}
                {sp.pausedRemaining !== null && <Button variant="secondary" icon={<Play className="size-5" aria-hidden />} onClick={() => act({ type: 'timer_resume' })}>Tiếp tục</Button>}
                <Button variant="secondary" icon={<Plus className="size-5" aria-hidden />} disabled={sp.deadline === null && sp.pausedRemaining === null} onClick={() => act({ type: 'timer_add', sec: 15 })}>15 giây</Button>
                {sp.kind === 'defense' ? (
                  <Button variant="secondary" onClick={() => act({ type: 'defense_end' })}>Kết thúc biện hộ</Button>
                ) : (
                  !sp.finished && <Button variant="secondary" icon={<SkipForward className="size-5" aria-hidden />} onClick={() => act({ type: 'speaker_next' })}>Người tiếp</Button>
                )}
              </div>
              {sp.kind !== 'defense' && (
                <details className="rounded-xl bg-surface-2 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Chọn người nói tiếp</summary>
                  <div className="mt-3">
                    <SeatPicker seats={living} selected={sp.current !== null ? [sp.current] : []} onToggle={(id) => act({ type: 'speaker_next', seat: id })} />
                  </div>
                </details>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">Chưa bắt đầu lượt nói.</p>
          )}
          {d.stage !== 'defense' && (
            <div className="mt-4 space-y-2 border-t border-line pt-3">
              <SwitchRow label="Tự động theo thứ tự chỗ ngồi" desc="Tự chuyển người khi hết giờ" checked={autoSpeak} onChange={setAutoSpeak} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => act({ type: 'speak_start', kind: 'intro', auto: autoSpeak })}>Tự giới thiệu ({s.settings.introSeconds}s)</Button>
                <Button variant="secondary" onClick={() => act({ type: 'speak_start', kind: 'debate', auto: autoSpeak })}>Tranh luận ({s.settings.debateSeconds}s)</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* vote */}
      {vote ? (
        <Card
          title={<span className="flex items-center gap-2">{vote.kind === 'captain' ? <Crown className="size-5 text-moon" aria-hidden /> : <VoteIcon className="size-5" aria-hidden />}{vote.kind === 'captain' ? 'Bầu Đội Trưởng' : vote.kind === 'confirm' ? `Xác nhận: ${seatName(pub, d.accused)}` : vote.round > 1 ? 'Bỏ phiếu lại' : 'Bỏ phiếu treo cổ'}</span>}
          action={<Countdown deadline={vote.deadline} paused={vote.pausedRemaining} size="sm" />}
        >
          <ul className="mb-3 space-y-1.5">
            {vote.eligible.map((id) => {
              const b = vote.ballots[id];
              return (
                <li key={id} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{seatName(pub, id)}</span>
                    <OfflineDot {...phone(id)} />
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={cx('text-xs', b === undefined ? 'text-muted' : 'text-ok')}>
                      {b === undefined ? 'chưa bỏ' : b === 'blank' ? 'trắng' : b === 'live' ? 'Sống' : b === 'die' ? 'Chết' : `→ ${seatName(pub, b as number)}`}
                    </span>
                    <button type="button" className="min-h-9 cursor-pointer rounded-xl border border-line px-2 text-xs" onClick={() => setProxySeat(proxySeat === id ? null : id)}>
                      Bỏ thay
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          {proxySeat !== null && (
            <div className="mb-3 space-y-2 rounded-xl border border-primary/40 p-3">
              <p className="text-sm font-semibold">Bỏ phiếu thay {seatName(pub, proxySeat)}:</p>
              {vote.kind === 'confirm' ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="success" onClick={() => act({ type: 'vote_cast', seat: proxySeat, target: 'live' }).then(() => setProxySeat(null))}>Sống</Button>
                  <Button variant="danger" onClick={() => act({ type: 'vote_cast', seat: proxySeat, target: 'die' }).then(() => setProxySeat(null))}>Chết</Button>
                </div>
              ) : (
                <>
                  <SeatPicker seats={living.filter((p) => vote.candidates.includes(p.id))} selected={[]} onToggle={(id) => act({ type: 'vote_cast', seat: proxySeat, target: id }).then(() => setProxySeat(null))} />
                  {vote.allowBlank && <Button variant="secondary" className="w-full" onClick={() => act({ type: 'vote_cast', seat: proxySeat, target: 'blank' }).then(() => setProxySeat(null))}>Phiếu trắng</Button>}
                </>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" icon={<Plus className="size-5" aria-hidden />} onClick={() => act({ type: 'timer_add', sec: 15 })}>15 giây</Button>
            {vote.deadline !== null ? (
              <Button variant="secondary" icon={<Pause className="size-5" aria-hidden />} onClick={() => act({ type: 'timer_pause' })}>Tạm dừng</Button>
            ) : (
              <Button variant="secondary" icon={<Play className="size-5" aria-hidden />} onClick={() => act({ type: 'timer_resume' })}>Tiếp tục</Button>
            )}
            <Button className="col-span-2" onClick={() => act({ type: 'vote_close' })}>Công bố kết quả ngay</Button>
          </div>
          {isDemo && <Button variant="ghost" className="mt-2 w-full" icon={<Bot className="size-5" aria-hidden />} onClick={() => act({ type: 'demo_bots' })}>Bot bỏ phiếu</Button>}
        </Card>
      ) : (
        d.stage !== 'dawn' &&
        d.stage !== 'defense' && (
          <div className="grid gap-2">
            <Button size="lg" icon={<VoteIcon className="size-5" aria-hidden />} onClick={() => act({ type: 'vote_start', kind: 'lynch' })}>
              Bắt đầu bỏ phiếu treo cổ ({s.settings.voteSeconds}s)
            </Button>
            {d.judgeSecondVote && d.lynchCount === 1 && <Alert kind="warn">Thẩm Phán đã yêu cầu thêm một lượt bỏ phiếu hôm nay.</Alert>}
          </div>
        )
      )}

      {pub.lastVote && pub.lastVote.at === `D${s.dayNum}` && !vote && (
        <Card title="Kết quả gần nhất">
          <VoteResult v={pub} r={pub.lastVote} />
        </Card>
      )}

      {d.stage !== 'dawn' && !vote && (
        <Button size="lg" variant="secondary" className="w-full" disabled={s.pending.length > 0} icon={<Moon className="size-5" aria-hidden />} onClick={() => act({ type: 'start_night' })}>
          Bắt đầu đêm {s.nightNum + 1}
        </Button>
      )}

      <details className="rounded-2xl border border-line bg-surface p-4">
        <summary className="cursor-pointer font-semibold">Công cụ quản trò</summary>
        <p className="mt-2 text-sm text-muted">Loại một người chơi ngay (ví dụ: rời ván). Hiệu ứng dây chuyền vẫn được áp dụng.</p>
        <div className="mt-3">
          <SeatPicker
            seats={living}
            selected={[]}
            onToggle={async (id) => {
              if (await ask({ title: `Loại ${seatName(pub, id)} (${roleName(s.seats.find((p) => p.id === id)?.role)})?`, confirmLabel: 'Loại', danger: true })) void act({ type: 'gm_kill', seat: id });
            }}
          />
        </div>
      </details>
    </div>
  );
}
