'use client';
import { useMemo, useState } from 'react';
import { foxSniff } from '@/apps/werewolf/engine/night';
import { ROLES, ROLE_ORDER, roleName } from '@/apps/werewolf/engine/roles';
import type { GameState, NightStep, RoleId } from '@/apps/werewolf/engine/types';
import { Button, SeatPicker, Segmented, cx } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';

export interface StepSubmit {
  (data: Record<string, unknown>): void;
}

/** GM input form for one night step (manual mode, or override in auto mode). */
export function StepForm({ s, step, witchVictims, onSubmit, busy, submitLabel = 'Xác nhận & tiếp' }: { s: GameState; step: NightStep; witchVictims: number[]; onSubmit: StepSubmit; busy: boolean; submitLabel?: string }) {
  const [sel, setSel] = useState<number[]>([]);
  const [card, setCard] = useState<RoleId | null>(null);
  const [heal, setHeal] = useState<number | null>(null);
  const [poison, setPoison] = useState<number | null>(null);
  const [ident, setIdent] = useState<Record<string, number[]>>({});
  const [identRole, setIdentRole] = useState<RoleId | null>(null);
  const living = s.seats.filter((p) => p.alive);
  const seatsUi = s.seats.map((p) => ({ id: p.id, name: p.name, alive: p.alive, captain: s.captain === p.id }));
  const livingUi = seatsUi.filter((p) => p.alive);
  const actorNames = step.actors.map((id) => s.seats.find((p) => p.id === id)?.name).filter(Boolean).join(', ');
  const actor = step.actors[0] !== undefined ? s.seats.find((p) => p.id === step.actors[0]) : undefined;
  const pick1 = (id: number) => setSel((x) => (x[0] === id ? [] : [id]));
  const pickN = (max: number) => (id: number) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length < max ? [...x, id] : x));
  const roleHint = (id: number) => <RoleChip role={s.seats.find((p) => p.id === id)?.role ?? null} />;
  const wolvesTarget = s.night?.actions.wolves?.target ?? null;

  const identRoles = useMemo(() => ROLE_ORDER.filter((r) => (s.deck[r] ?? 0) > 0 && r !== 'villager'), [s.deck]);

  const who = (
    <p className="mb-3 text-sm text-muted">
      {step.actors.length ? <>Người thực hiện: <b className="text-fg">{actorNames}</b></> : 'Không ai thực hiện (đã chết / không có trong ván) — vẫn gọi để giữ bí mật.'}
    </p>
  );
  const none = (label: string, key = 'target') => (
    <Button variant="ghost" className="w-full" disabled={busy} onClick={() => onSubmit({ [key]: null })}>
      {label}
    </Button>
  );
  const submit = (data: Record<string, unknown>, disabled = false) => (
    <Button className="w-full" size="lg" loading={busy} disabled={disabled} onClick={() => onSubmit(data)}>
      {submitLabel}
    </Button>
  );

  switch (step.key) {
    case 'identify': {
      const taken = new Map<number, string>();
      for (const [r, ids] of Object.entries(ident)) for (const id of ids) taken.set(id, r);
      return (
        <div className="space-y-3">
          <p className="text-sm text-muted">Gọi từng vai giơ tay, chọn vai rồi chạm vào người giơ tay. Người không được chọn sẽ là Dân Làng.</p>
          <div className="flex flex-wrap gap-2">
            {identRoles.map((r) => (
              <button key={r} type="button" onClick={() => setIdentRole(r)} className={cx('min-h-11 cursor-pointer rounded-full border px-3 text-sm font-semibold', identRole === r ? 'border-primary bg-primary/25' : 'border-line bg-surface-2')}>
                {roleName(r)} {(ident[r] ?? []).length}/{s.deck[r]}
              </button>
            ))}
          </div>
          {identRole && (
            <SeatPicker
              seats={seatsUi}
              max={s.deck[identRole] ?? 1}
              selected={ident[identRole] ?? []}
              onToggle={(id) =>
                setIdent((m) => {
                  const cur = m[identRole] ?? [];
                  const next = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < (s.deck[identRole] ?? 1) ? [...cur, id] : cur;
                  return { ...m, [identRole]: next };
                })
              }
              disabled={(p) => taken.has(p.id) && taken.get(p.id) !== identRole}
              hint={(p) => (taken.has(p.id) && taken.get(p.id) !== identRole ? <span className="text-xs text-muted">{roleName(taken.get(p.id) as RoleId)}</span> : null)}
            />
          )}
          {submit({ identify: ident })}
        </div>
      );
    }
    case 'thief':
      return (
        <div className="space-y-2">
          {who}
          <div className="grid grid-cols-2 gap-2">
            {s.centerCards.map((c, i) => (
              <Button key={i} variant="secondary" disabled={busy || !step.actors.length} onClick={() => onSubmit({ take: i })}>
                Lấy {ROLES[c].name}
              </Button>
            ))}
          </div>
          <Button variant="ghost" className="w-full" disabled={busy} onClick={() => onSubmit({ take: null })}>Giữ nguyên / bỏ qua</Button>
        </div>
      );
    case 'wolf_hound':
      return (
        <div className="space-y-2">
          {who}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => onSubmit({ side: 'village' })}>Phe Dân</Button>
            <Button variant="danger" disabled={busy} onClick={() => onSubmit({ side: 'wolf' })}>Phe Sói</Button>
          </div>
        </div>
      );
    case 'cupid':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} max={2} onToggle={pickN(2)} />
          {submit({ lovers: sel }, sel.length !== 2)}
        </div>
      );
    case 'wild_child':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} disabled={(p) => step.actors.includes(p.id)} />
          {submit({ model: sel[0] }, sel.length !== 1)}
        </div>
      );
    case 'actor':
      return (
        <div className="space-y-3">
          {who}
          <Segmented label="Lá bài" value={card ?? ''} onChange={(c) => setCard(c as RoleId)} options={s.settings.actorCards.filter((c) => !(actor?.actorUsed ?? []).includes(c)).map((c) => ({ value: c, label: ROLES[c].name }))} />
          {card && <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} hint={card === 'seer' ? (p) => roleHint(p.id) : undefined} />}
          {submit({ card, target: sel[0] }, !card || sel.length !== 1)}
        </div>
      );
    case 'guard':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} disabled={(p) => p.id === actor?.guardLast} hint={(p) => (p.id === actor?.guardLast ? <span className="text-xs text-muted">đêm trước</span> : null)} />
          {submit({ target: sel[0] }, sel.length !== 1)}
          {none('Không bảo vệ ai')}
        </div>
      );
    case 'seer':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} hint={(p) => roleHint(p.id)} />
          {submit({ target: sel[0] }, sel.length !== 1)}
        </div>
      );
    case 'fox':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker
            seats={livingUi}
            selected={sel}
            onToggle={pick1}
            hint={(p) => (sel[0] === p.id ? <span className={cx('text-xs font-bold', foxSniff(s, p.id) ? 'text-wolf' : 'text-village')}>{foxSniff(s, p.id) ? 'có sói' : 'không sói'}</span> : null)}
          />
          {submit({ target: sel[0] }, sel.length !== 1)}
        </div>
      );
    case 'raven':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} />
          {submit({ target: sel[0] }, sel.length !== 1)}
          {none('Không đánh dấu')}
        </div>
      );
    case 'wolves':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} disabled={(p) => !!s.seats.find((x) => x.id === p.id)?.wolfSide} />
          {submit({ target: sel[0] }, sel.length !== 1)}
          {none('Không cắn ai')}
        </div>
      );
    case 'cursed':
      return (
        <div className="space-y-3">
          {who}
          <p>Nạn nhân của bầy sói: <b>{s.seats.find((p) => p.id === wolvesTarget)?.name ?? '—'}</b></p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="danger" disabled={busy} onClick={() => onSubmit({ infect: true })}>Lây nhiễm</Button>
            <Button variant="secondary" disabled={busy} onClick={() => onSubmit({ infect: false })}>Không</Button>
          </div>
        </div>
      );
    case 'big_bad_wolf':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} disabled={(p) => !!s.seats.find((x) => x.id === p.id)?.wolfSide || p.id === wolvesTarget} />
          {submit({ target: sel[0] }, sel.length !== 1)}
          {none('Không cắn thêm')}
        </div>
      );
    case 'white_werewolf':
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} onToggle={pick1} disabled={(p) => !s.seats.find((x) => x.id === p.id)?.wolfSide || step.actors.includes(p.id)} />
          {submit({ target: sel[0] }, sel.length !== 1)}
          {none('Không giết')}
        </div>
      );
    case 'witch':
      return (
        <div className="space-y-4">
          {who}
          <div>
            <p className="font-semibold">Nạn nhân: {witchVictims.length ? witchVictims.map((id) => s.seats.find((p) => p.id === id)?.name).join(', ') : 'không có'}</p>
            <p className="text-xs text-muted">Bình cứu: {actor?.witchHeal ? 'còn' : 'đã dùng'} · Bình độc: {actor?.witchPoison ? 'còn' : 'đã dùng'}</p>
            {actor?.witchHeal && (
              <div className="mt-2 flex flex-wrap gap-2">
                {witchVictims.map((id) => (
                  <button key={id} type="button" onClick={() => setHeal(heal === id ? null : id)} className={cx('min-h-11 cursor-pointer rounded-full border px-4 font-semibold', heal === id ? 'border-ok bg-ok/20 text-ok' : 'border-line bg-surface-2')}>
                    Cứu {s.seats.find((p) => p.id === id)?.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {actor?.witchPoison && (
            <div>
              <p className="mb-2 font-semibold">Đầu độc (tùy chọn)</p>
              <SeatPicker seats={livingUi} selected={poison !== null ? [poison] : []} onToggle={(id) => setPoison(poison === id ? null : id)} />
            </div>
          )}
          {submit({ heal, poison })}
        </div>
      );
    case 'piper': {
      const need = Math.min(2, living.filter((p) => !p.charmed && p.role !== 'piper').length);
      return (
        <div className="space-y-3">
          {who}
          <SeatPicker seats={livingUi} selected={sel} max={need} onToggle={pickN(need)} disabled={(p) => !!s.seats.find((x) => x.id === p.id)?.charmed || step.actors.includes(p.id)} />
          {submit({ targets: sel }, sel.length !== need)}
        </div>
      );
    }
    case 'lovers':
    case 'sisters':
    case 'brothers':
    case 'charmed':
      return (
        <div className="space-y-3">
          {who}
          {submit({})}
        </div>
      );
  }
}
