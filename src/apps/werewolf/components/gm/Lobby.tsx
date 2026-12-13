'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Hourglass, Minus, Plus, Shuffle, Trash2, Tv, UserPlus } from 'lucide-react';
import { deckSize, suggestDeck, wolfCount, type Deck } from '@/apps/werewolf/engine/deck';
import type { GMView } from '@/apps/werewolf/engine/projections';
import { ACTOR_CARD_OPTIONS, PRESET_ROLES, ROLES, ROLE_ORDER, type DeckPreset } from '@/apps/werewolf/engine/roles';
import type { RoleId } from '@/apps/werewolf/engine/types';
import { Alert, Button, Card, OfflineDot, Segmented, SwitchRow, cx, inputCls, useConfirm } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import type { GmAct } from './GMApp';
import { phoneOf, type Presence } from '@/apps/werewolf/client/useRoom';

export function Lobby({ g, act, code, presence }: { g: GMView; act: GmAct; code: string; presence: Presence }) {
  const ask = useConfirm();
  const s = g.state;
  const [preset, setPreset] = useState<DeckPreset>('basic');
  const [newName, setNewName] = useState('');
  const n = s.seats.length;
  const size = deckSize(s.deck);
  const needed = n + (s.deck.thief ? 2 : 0);
  const setCount = (r: RoleId, c: number) => act({ type: 'set_deck', deck: { ...s.deck, [r]: Math.max(0, c) } as Deck });
  const readyCount = s.seats.filter((p) => p.ready).length;
  const notReady = s.seats.filter((p) => !p.ready).map((p) => p.name);
  const visibleRoles = ROLE_ORDER.filter((r) => PRESET_ROLES[preset].includes(r) || (s.deck[r] ?? 0) > 0);

  return (
    <div className="space-y-4">
      <Card
        title={`Người chơi (${n})`}
        action={
          <a href={`/werewolf/r/${code}/screen`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-moon">
            <Tv className="size-4" aria-hidden /> Mở màn hình chung
          </a>
        }
      >
        <p className={cx('mb-2 text-sm font-semibold', n < 6 ? 'text-warn' : readyCount === n ? 'text-ok' : 'text-muted')} aria-live="polite">
          {n < 6 ? `Cần thêm ${6 - n} người (tối thiểu 6)` : readyCount === n ? 'Tất cả đã sẵn sàng' : `${readyCount}/${n} sẵn sàng`}
        </p>
        <p className="mb-3 text-sm text-muted">Người chơi vào bằng mã <b className="text-fg">{code}</b> hoặc quét QR trên màn hình chung. Thứ tự dưới đây là thứ tự chỗ ngồi (theo chiều kim đồng hồ).</p>
        <div className="mb-3 rounded-xl border border-line px-3">
          <SwitchRow
            label="Khóa phòng"
            desc={s.locked ? 'Không ai vào thêm được, phòng cũng không hiện trên trang chủ nữa.' : 'Đủ người rồi thì khóa lại để người lạ không vào được.'}
            checked={!!s.locked}
            onChange={(locked) => act({ type: 'set_locked', locked })}
          />
        </div>
        <ul className="space-y-1.5">
          {s.seats.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5">
              <span className="tabular w-6 text-sm text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              {p.bot ? <span className="text-xs text-muted">bot</span> : <OfflineDot {...phoneOf(presence, p.id)} compact />}
              <button
                type="button"
                aria-pressed={!!p.ready}
                aria-label={`${p.name}: ${p.ready ? 'sẵn sàng' : 'chưa sẵn sàng'}. Bấm để đổi`}
                title="Đánh dấu thay cho người không có điện thoại"
                className={cx(
                  'inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl px-2 text-xs font-semibold',
                  p.ready ? 'bg-ok/15 text-ok' : 'bg-surface-3 text-muted hover:text-fg',
                )}
                onClick={() => act({ type: 'set_ready', seat: p.id, ready: !p.ready })}
              >
                {p.ready ? <Check className="size-4" aria-hidden /> : <Hourglass className="size-4" aria-hidden />}
                <span className="max-sm:sr-only">{p.ready ? 'Sẵn sàng' : 'Chưa'}</span>
              </button>
              <button type="button" aria-label={`Đưa ${p.name} lên`} className="grid size-10 cursor-pointer place-items-center rounded-2xl hover:bg-surface-3" onClick={() => act({ type: 'move_seat', seat: p.id, dir: -1 })}>
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Đưa ${p.name} xuống`} className="grid size-10 cursor-pointer place-items-center rounded-2xl hover:bg-surface-3" onClick={() => act({ type: 'move_seat', seat: p.id, dir: 1 })}>
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Xóa ${p.name}`} className="grid size-10 cursor-pointer place-items-center rounded-2xl text-danger-fg hover:bg-surface-3" onClick={async () => (await ask({ title: `Xóa ${p.name} khỏi phòng?`, message: p.bot ? undefined : 'Điện thoại này sẽ không vào lại được phòng, kể cả khi đổi tên.', confirmLabel: 'Xóa', danger: true })) && act({ type: 'remove_seat', seat: p.id })}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (newName.trim()) void act({ type: 'add_seat', name: newName.trim() }).then(() => setNewName(''));
          }}
        >
          <input aria-label="Thêm người chơi không có điện thoại" placeholder="Thêm người không có điện thoại…" className={inputCls} value={newName} maxLength={24} onChange={(e) => setNewName(e.target.value)} />
          <Button type="submit" variant="secondary" aria-label="Thêm" icon={<UserPlus className="size-5" aria-hidden />} />
        </form>
      </Card>

      <Card title="Bộ bài">
        <div className="space-y-3">
          <Segmented
            label="Bộ bài mẫu"
            value={preset}
            onChange={setPreset}
            options={[
              { value: 'basic', label: 'Cơ bản' },
              { value: 'advanced', label: 'Nâng cao' },
              { value: 'full', label: 'Đầy đủ' },
            ]}
          />
          <Button variant="secondary" className="w-full" icon={<Shuffle className="size-5" aria-hidden />} disabled={n < 1} onClick={() => act({ type: 'set_deck', deck: suggestDeck(preset, n) })}>
            Gợi ý bộ bài cho {n} người
          </Button>
          <p className={cx('text-sm font-semibold', size === needed ? 'text-ok' : 'text-warn')}>
            {size}/{needed} lá · {wolfCount(s.deck)} sói{s.deck.thief ? ' · có Kẻ Trộm (+2 lá thừa)' : ''}
          </p>
          <ul className="divide-y divide-line">
            {visibleRoles.map((r) => {
              const c = s.deck[r] ?? 0;
              const step = ROLES[r].min ?? 1;
              return (
                <li key={r} className="flex items-center gap-2 py-1.5">
                  <div className="min-w-0 flex-1">
                    <RoleChip role={r} />
                    <p className="mt-0.5 truncate text-xs text-muted">{ROLES[r].short}</p>
                  </div>
                  <button type="button" aria-label={`Bớt ${ROLES[r].name}`} disabled={c === 0} className="grid size-11 cursor-pointer place-items-center rounded-2xl bg-surface-2 disabled:opacity-30" onClick={() => setCount(r, c - step)}>
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span className="tabular w-6 text-center font-bold">{c}</span>
                  <button type="button" aria-label={`Thêm ${ROLES[r].name}`} className="grid size-11 cursor-pointer place-items-center rounded-2xl bg-surface-2" onClick={() => setCount(r, c + step)}>
                    <Plus className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          {(s.deck.actor ?? 0) > 0 && (
            <div>
              <p className="mb-1 text-sm font-semibold">3 lá bài cho Diễn Viên</p>
              <div className="flex flex-wrap gap-2">
                {ACTOR_CARD_OPTIONS.map((r) => {
                  const on = s.settings.actorCards.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={on}
                      onClick={() => act({ type: 'update_settings', patch: { actorCards: on ? s.settings.actorCards.filter((x) => x !== r) : [...s.settings.actorCards, r].slice(0, 3) } })}
                      className={cx('min-h-10 cursor-pointer rounded-xl border px-3 text-sm font-semibold', on ? 'border-primary bg-primary/25' : 'border-line')}
                    >
                      {ROLES[r].name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {g.deckCheck.errors.map((e, i) => (
            <Alert key={`e${i}`} kind="error">{e}</Alert>
          ))}
          {g.deckCheck.warnings.map((w, i) => (
            <Alert key={`w${i}`} kind="warn">{w}</Alert>
          ))}
        </div>
      </Card>

      {s.settings.nightMode === 'manual' && (
        <Card title="Cách chia bài">
          <Segmented
            label="Cách chia bài"
            value={s.settings.dealMode}
            onChange={(v) => act({ type: 'update_settings', patch: { dealMode: v } })}
            options={[
              { value: 'app', label: 'Ứng dụng chia' },
              { value: 'physical', label: 'Bài vật lý' },
            ]}
          />
          <p className="mt-2 text-xs text-muted">Bài vật lý: đêm đầu quản trò chạm vào người giơ tay để nhận diện vai.</p>
        </Card>
      )}

      <Button size="xl" className="w-full" disabled={g.deckCheck.errors.length > 0} onClick={async () =>
          (await ask(
            notReady.length
              ? { title: 'Vẫn chia bài và bắt đầu đêm 1?', message: `Còn ${notReady.length} người chưa sẵn sàng: ${notReady.join(', ')}.`, confirmLabel: 'Vẫn chia bài' }
              : { title: 'Chia bài và bắt đầu đêm 1?', confirmLabel: 'Chia bài' },
          )) && act({ type: 'deal' })
        }>
        Chia bài & bắt đầu
      </Button>
    </div>
  );
}
