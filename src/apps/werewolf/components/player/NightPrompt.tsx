'use client';
import { useState } from 'react';
import { Check, Eye, Moon, PawPrint } from 'lucide-react';
import type { Action } from '@/apps/werewolf/engine/game';
import type { PlayerView } from '@/apps/werewolf/engine/projections';
import { ROLES } from '@/apps/werewolf/engine/roles';
import type { RoleId } from '@/apps/werewolf/engine/types';
import type { ActResult } from '@/apps/werewolf/client/useRoom';
import { Alert, Button, Countdown, SeatPicker, cx, useToast } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { seatName } from '@/apps/werewolf/components/shared';

type Act = (a: Action) => Promise<ActResult>;

/** Sleeping screen shown to everyone at night — identical whether or not you act. */
export function Sleeping({ v }: { v: PlayerView }) {
  return (
    <div className="grid min-h-[55vh] place-items-center text-center">
      <div>
        <Moon className="mx-auto size-14 text-moon/80" aria-hidden />
        <p className="mt-4 text-2xl font-bold">Đêm {v.nightNum}</p>
        <p className="mt-1 text-muted">Hãy nhắm mắt. Điện thoại sẽ rung khi đến lượt bạn.</p>
      </div>
    </div>
  );
}

export function NightPrompt({ v, act }: { v: PlayerView; act: Act }) {
  const p = v.prompt!;
  const [sel, setSel] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [card, setCard] = useState<RoleId | null>(null);
  const [heal, setHeal] = useState<number | null>(null);
  const [poison, setPoison] = useState<number | null>(null);
  const me = v.me.seatId;
  const living = v.seats.filter((s) => s.alive);
  const pack = new Set(v.pack);

  const toast = useToast();
  const send = async (step: string, data: Record<string, unknown>) => {
    setBusy(true);
    setErr(null);
    const r = await act({ type: 'night_act', step, data } as Action);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error ?? 'Lỗi');
      toast(r.error ?? 'Không gửi được, thử lại nhé');
    } else toast('Đã gửi lựa chọn', 'ok');
    return r;
  };
  const toggle = (max: number) => (id: number) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : max === 1 ? [id] : s.length < max ? [...s, id] : s));

  const header = (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <h2 className="font-display text-4xl">{p.label}</h2>
        <p className="mt-1 text-sm font-semibold text-moon">Đến lượt bạn</p>
      </div>
      <Countdown deadline={p.deadline} paused={null} vibrate size="sm" label="Thời gian còn lại" />
    </div>
  );

  if (p.done && p.step !== 'wolves' && !p.infoText) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-center">
        <div>
          <Check className="mx-auto size-12 text-ok" aria-hidden />
          <p className="mt-3 text-xl font-bold">Đã ghi nhận</p>
          <p className="text-muted">Hãy nhắm mắt chờ trời sáng.</p>
          {v.notes.length > 0 && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-lg font-semibold">{v.notes[v.notes.length - 1].text}</p>}
        </div>
      </div>
    );
  }

  const body = (() => {
    switch (p.step) {
      case 'peek':
        return (
          <div className="space-y-3">
            <p className="text-muted">Bầy sói đang thức. Bạn có muốn hé mắt? Bạn sẽ thấy một con sói — nhưng có thể bị phát hiện.</p>
            {p.peeked ? (
              <p className="rounded-xl bg-surface-2 p-3 text-lg font-semibold">{v.notes[v.notes.length - 1]?.text}</p>
            ) : (
              <Button size="lg" className="w-full" loading={busy} icon={<Eye className="size-5" aria-hidden />} onClick={async () => {
                setBusy(true);
                const r = await act({ type: 'peek' });
                if (!r.ok) setErr(r.error ?? 'Lỗi');
                setBusy(false);
              }}>
                Hé mắt
              </Button>
            )}
          </div>
        );
      case 'lovers':
      case 'sisters':
      case 'brothers':
      case 'charmed':
        return <p className="rounded-xl bg-surface-2 p-4 text-lg font-semibold">{p.infoText || 'Mở mắt và nhìn nhau.'}</p>;
      case 'thief':
        return (
          <div className="space-y-3">
            <p className="text-muted">Hai lá bài thừa:</p>
            <div className="grid grid-cols-2 gap-2">
              {(p.centerCards ?? []).map((c, i) => (
                <Button key={i} variant="secondary" size="lg" disabled={busy} onClick={() => send('thief', { take: i })}>
                  Lấy {ROLES[c].name}
                </Button>
              ))}
            </div>
            <Button variant="ghost" className="w-full" disabled={busy} onClick={() => send('thief', { take: null })}>
              Giữ nguyên
            </Button>
          </div>
        );
      case 'wolf_hound':
        return (
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="secondary" onClick={() => send('wolf_hound', { side: 'village' })}>Phe Dân</Button>
            <Button size="lg" variant="danger" onClick={() => send('wolf_hound', { side: 'wolf' })}>Phe Sói</Button>
          </div>
        );
      case 'actor':
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(p.actorCards ?? []).map((c) => (
                <button key={c} type="button" onClick={() => setCard(c)} className={cx('min-h-11 cursor-pointer rounded-xl border px-4 font-semibold', card === c ? 'border-primary bg-primary/25' : 'border-line bg-surface-2')}>
                  {ROLES[c].name}
                </button>
              ))}
            </div>
            {card && (
              <>
                <SeatPicker seats={living} selected={sel} onToggle={toggle(1)} disabled={(s) => card === 'guard' && s.id === p.guardLast} />
                <Button className="w-full" size="lg" loading={busy} disabled={!sel.length} onClick={() => send('actor', { card, target: sel[0] })}>Xác nhận</Button>
              </>
            )}
          </div>
        );
      case 'wolves': {
        const votes = p.wolfVotes ?? {};
        const mine = votes[me];
        return (
          <div className="space-y-3">
            {v.peekAlert && <Alert kind="warn">{v.peekAlert}</Alert>}
            <p className="text-muted">Chọn nạn nhân. Khi cả bầy cùng chọn một người, lựa chọn được chốt. Hết giờ: theo đa số.</p>
            <SeatPicker
              seats={living}
              selected={mine !== undefined && mine !== null ? [mine] : []}
              onToggle={async (id) => {
                setErr(null);
                const r = await act({ type: 'wolf_vote', target: id });
                if (!r.ok) {
                  setErr(r.error ?? 'Lỗi');
                  toast(r.error ?? 'Không gửi được, thử lại nhé');
                }
              }}
              disabled={(s) => pack.has(s.id) || s.id === me || p.done}
              hint={(s) => {
                const n = Object.values(votes).filter((x) => x === s.id).length;
                return n ? (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-wolf/20 px-2 text-sm font-bold text-wolf">
                    <PawPrint className="size-3.5" aria-hidden />
                    {n}
                  </span>
                ) : null;
              }}
            />
            <ul className="text-sm text-muted">
              {[me, ...v.pack].map((w) => (
                <li key={w}>
                  {seatName(v, w)}: {votes[w] === undefined ? 'đang chọn…' : votes[w] === null ? 'không cắn' : seatName(v, votes[w])}
                </li>
              ))}
            </ul>
            {p.done && <Alert kind="ok">Bầy sói đã thống nhất. Hãy nhắm mắt.</Alert>}
          </div>
        );
      }
      case 'cursed':
        return (
          <div className="space-y-3">
            <p>Nạn nhân: <b>{seatName(v, p.victims?.[0])}</b>. Biến người này thành sói thay vì giết? (một lần mỗi ván)</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="danger" onClick={() => send('cursed', { infect: true })}>Lây nhiễm</Button>
              <Button variant="secondary" onClick={() => send('cursed', { infect: false })}>Không</Button>
            </div>
          </div>
        );
      case 'witch': {
        const victims = p.victims ?? [];
        return (
          <div className="space-y-4">
            <div>
              <p className="font-semibold">Nạn nhân đêm nay: {victims.length ? victims.map((x) => seatName(v, x)).join(', ') : 'không có ai'}</p>
              {p.witchHeal && victims.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {victims.map((x) => (
                    <button key={x} type="button" onClick={() => setHeal(heal === x ? null : x)} className={cx('min-h-11 cursor-pointer rounded-xl border px-4 font-semibold', heal === x ? 'border-ok bg-ok/20 text-ok' : 'border-line bg-surface-2')}>
                      Cứu {seatName(v, x)}
                    </button>
                  ))}
                </div>
              )}
              {!p.witchHeal && <p className="text-sm text-muted">Bình cứu đã dùng.</p>}
            </div>
            <div>
              <p className="font-semibold">Bình độc {p.witchPoison ? '(chọn để đầu độc, hoặc bỏ trống)' : '— đã dùng'}</p>
              {p.witchPoison && (
                <div className="mt-2">
                  <SeatPicker seats={living} selected={poison !== null ? [poison] : []} onToggle={(id) => setPoison(poison === id ? null : id)} disabled={(s) => s.id === heal} />
                </div>
              )}
            </div>
            <Button className="w-full" size="lg" loading={busy} onClick={() => send('witch', { heal, poison })}>Xác nhận</Button>
          </div>
        );
      }
      default: {
        // single/multi target steps
        const conf: Record<string, { max: number; none?: string; filter?: (id: number) => boolean; key: string }> = {
          cupid: { max: 2, key: 'lovers' },
          wild_child: { max: 1, key: 'model', filter: (id) => id !== me },
          guard: { max: 1, key: 'target', none: 'Không bảo vệ ai', filter: (id) => id !== p.guardLast },
          seer: { max: 1, key: 'target', filter: (id) => id !== me },
          fox: { max: 1, key: 'target' },
          raven: { max: 1, key: 'target', none: 'Không đánh dấu' },
          big_bad_wolf: { max: 1, key: 'target', none: 'Không cắn thêm', filter: (id) => !pack.has(id) && id !== me && !(p.victims ?? []).includes(id) },
          white_werewolf: { max: 1, key: 'target', none: 'Không giết', filter: (id) => pack.has(id) },
          piper: { max: p.piperNeed ?? 2, key: 'targets', filter: (id) => id !== me },
        };
        const c = conf[p.step];
        if (!c) return null;
        const value = c.max === 1 ? sel[0] : sel;
        return (
          <div className="space-y-3">
            <SeatPicker seats={living} selected={sel} onToggle={toggle(c.max)} max={c.max} disabled={(s) => (c.filter ? !c.filter(s.id) : false)} />
            <Button className="w-full" size="lg" loading={busy} disabled={sel.length !== c.max} onClick={() => send(p.step, { [c.key]: value })}>
              Xác nhận{c.max > 1 ? ` (${sel.length}/${c.max})` : ''}
            </Button>
            {c.none && (
              <Button variant="ghost" className="w-full" disabled={busy} onClick={() => send(p.step, { [c.key]: null })}>
                {c.none}
              </Button>
            )}
          </div>
        );
      }
    }
  })();

  return (
    <div className="rounded-2xl border border-primary/40 bg-surface p-4">
      {header}
      {v.me.role && <RoleChip role={v.me.role} team={v.me.team ?? undefined} className="mb-3" />}
      {body}
      {err && <div className="mt-3"><Alert kind="error">{err}</Alert></div>}
    </div>
  );
}
