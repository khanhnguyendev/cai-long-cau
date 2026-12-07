'use client';
import type { Settings } from '@/apps/werewolf/engine/types';
import { Card, Segmented, SwitchRow } from '@/platform/ui/ui';
import type { GmAct } from './GMApp';

function NumberRow({ label, value, min, max, step = 5, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-32 accent-[var(--color-primary)]" aria-label={label} />
        <span className="tabular w-12 text-right text-sm font-bold">{value}s</span>
      </span>
    </label>
  );
}

export function SettingsPanel({ st, act, phase }: { st: Settings; act: GmAct; phase: string }) {
  const set = (patch: Partial<Settings>) => act({ type: 'update_settings', patch });
  return (
    <div className="space-y-4">
      <Card title="Luật chơi">
        <p className="mb-2 text-sm text-muted">Chế độ đêm: <b className="text-fg">{st.nightMode === 'auto' ? 'Tự động' : 'Thủ công'}</b>{phase !== 'lobby' && ' (đã khóa)'}</p>
        <div className="divide-y divide-line">
          <SwitchRow label="Đội Trưởng" desc="Bầu ngày 1, phiếu x2, phá thế hòa" checked={st.captainEnabled} onChange={(v) => set({ captainEnabled: v })} />
          <SwitchRow label="Lộ vai khi chết" checked={st.revealRolesOnDeath} onChange={(v) => set({ revealRolesOnDeath: v })} />
          <SwitchRow label="Hiện số sói còn lại" checked={st.showWolfCount} onChange={(v) => set({ showWolfCount: v })} />
          <SwitchRow label="Bỏ phiếu công khai" desc="Công bố ai bầu ai sau khi hết giờ" checked={st.publicVote} onChange={(v) => set({ publicVote: v })} />
          <SwitchRow label="Người chết xem được mọi vai" checked={st.deadSeeRoles} onChange={(v) => set({ deadSeeRoles: v })} />
          <SwitchRow label="Kịch bản chữ lớn" desc="Tắt nếu quản trò tự đọc" checked={st.scriptLargeText} onChange={(v) => set({ scriptLargeText: v })} />
          <SwitchRow label="Tự hiện bản tóm tắt" desc="Tự gửi lên TV và điện thoại" checked={st.autoShowRecaps} onChange={(v) => set({ autoShowRecaps: v })} />
          <SwitchRow label="Sói thắng khi ngang số dân" desc="Mặc định: sói phải giết hết dân" checked={st.wolvesWinOnParity} onChange={(v) => set({ wolvesWinOnParity: v })} />
        </div>
      </Card>
      <Card title="Bảo Vệ + Phù Thủy cùng cứu một người">
        <Segmented label="Bảo Vệ và Phù Thủy cùng cứu" value={st.guardWitchSameTarget} onChange={(v) => set({ guardWitchSameTarget: v })} options={[{ value: 'survives', label: 'Sống' }, { value: 'dies', label: 'Chết' }]} />
      </Card>
      <Card title="Khi hòa phiếu">
        <Segmented label="Khi hòa phiếu" value={st.tieRule} onChange={(v) => set({ tieRule: v })} options={[{ value: 'revote', label: 'Bầu lại, vẫn hòa: không ai chết' }, { value: 'scapegoat', label: 'Kẻ Thế Mạng chết' }]} />
      </Card>
      <Card title="Luật nhà: biện hộ">
        <SwitchRow label="Người bị tố biện hộ rồi bỏ phiếu Sống/Chết" desc="Chết nếu 'Chết' > 'Sống'; hòa thì sống" checked={st.houseRuleDefense} onChange={(v) => set({ houseRuleDefense: v })} />
        <SwitchRow label="Người bị tố được bỏ phiếu" checked={st.accusedMayVote} onChange={(v) => set({ accusedMayVote: v })} disabled={!st.houseRuleDefense} />
      </Card>
      <Card title="Thời gian">
        <NumberRow label="Tự giới thiệu" value={st.introSeconds} min={30} max={60} onChange={(v) => set({ introSeconds: v })} />
        <NumberRow label="Tranh luận (mỗi người)" value={st.debateSeconds} min={30} max={300} step={15} onChange={(v) => set({ debateSeconds: v })} />
        <NumberRow label="Bỏ phiếu" value={st.voteSeconds} min={30} max={45} onChange={(v) => set({ voteSeconds: v })} />
        <NumberRow label="Biện hộ" value={st.defenseSeconds} min={30} max={120} step={15} onChange={(v) => set({ defenseSeconds: v })} />
        {st.nightMode === 'auto' && <NumberRow label="Mỗi bước đêm (tối đa)" value={st.nightStepSeconds} min={15} max={60} onChange={(v) => set({ nightStepSeconds: v })} />}
      </Card>
    </div>
  );
}
