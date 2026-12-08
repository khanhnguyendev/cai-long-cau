'use client';
import { Home, PawPrint, Sparkles } from 'lucide-react';
import { cx } from '@/platform/ui/cx';
import { ROLES } from '@/apps/werewolf/engine/roles';
import type { RoleId, Team } from '@/apps/werewolf/engine/types';

export const TEAM_STYLE: Record<Team, { label: string; cls: string; Icon: typeof PawPrint }> = {
  wolf: { label: 'Phe Sói', cls: 'text-wolf border-wolf/40 bg-wolf/10', Icon: PawPrint },
  village: { label: 'Phe Dân', cls: 'text-village border-village/40 bg-village/10', Icon: Home },
  solo: { label: 'Đơn độc', cls: 'text-solo border-solo/40 bg-solo/10', Icon: Sparkles },
};

export function RoleChip({ role, team, className }: { role: RoleId | null; team?: Team; className?: string }) {
  if (!role) return <span className={cx('rounded-md border border-line px-1.5 py-0.5 text-xs text-muted', className)}>Chưa rõ</span>;
  const t = TEAM_STYLE[team ?? ROLES[role].team];
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-xl border px-2 py-0.5 text-xs font-semibold', t.cls, className)}>
      <t.Icon className="size-3.5" aria-hidden />
      {ROLES[role].name}
    </span>
  );
}

export function TeamBadge({ team }: { team: Team }) {
  const t = TEAM_STYLE[team];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-title text-sm', t.cls)}>
      <t.Icon className="size-4" aria-hidden />
      {t.label}
    </span>
  );
}
