'use client';
import { useState } from 'react';
import { Crown, ExternalLink, KeyRound, Skull } from 'lucide-react';
import { api } from '@/platform/client/api';
import type { GMView } from '@/apps/werewolf/engine/projections';
import { Alert, Button, Card, NoVoteChip, OfflineDot } from '@/platform/ui/ui';
import { RoleChip } from '@/apps/werewolf/components/roleUi';
import { phoneOf, type Presence } from '@/apps/werewolf/client/useRoom';

export function PlayersPanel({ g, code, presence, isDemo }: { g: GMView; code: string; presence: Presence; isDemo: boolean }) {
  const s = g.state;
  const [issued, setIssued] = useState<{ seat: number; code: string; exp: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      {isDemo && (
        <Alert kind="info">Phòng thử: mở điện thoại của từng người chơi mẫu trong tab mới để thử như người chơi thật.</Alert>
      )}
      <Card title="Người chơi">
        <ul className="divide-y divide-line">
          {s.seats.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
              {!p.alive && <Skull className="size-4 text-muted" aria-label="đã chết" />}
              {s.captain === p.id && <Crown className="size-4 text-moon" aria-label="Đội Trưởng" />}
              <span className={`font-semibold ${!p.alive ? 'text-muted line-through' : ''}`}>{p.name}</span>
              <RoleChip role={p.role} team={p.role ? (p.wolfSide ? 'wolf' : undefined) : undefined} />
              {p.lover && <span className="text-xs text-pink-300">người yêu</span>}
              {p.infected && <span className="text-xs text-wolf">bị lây</span>}
              {p.charmed && <span className="text-xs text-solo">bị mê hoặc</span>}
              {p.idiotRevealed && <NoVoteChip />}
              {!p.bot && p.alive && <OfflineDot {...phoneOf(presence, p.id)} />}
              <span className="ml-auto flex gap-1">
                {isDemo && p.bot && (
                  <a className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-moon" href={`/werewolf/r/${code}/play?as=${p.id}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" aria-hidden /> Mở
                  </a>
                )}
                {!p.bot && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<KeyRound className="size-4" aria-hidden />}
                    onClick={async () => {
                      setErr(null);
                      try {
                        const r = await api<{ rejoinCode: string; expiresAt: string }>(`/api/werewolf/rooms/${code}/rejoin-code`, { method: 'POST', body: { seat: p.id } });
                        setIssued({ seat: p.id, code: r.rejoinCode, exp: r.expiresAt });
                      } catch (e) {
                        setErr(e instanceof Error ? e.message : 'Lỗi');
                      }
                    }}
                  >
                    Mã vào lại
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {issued && (
          <div className="mt-3 rounded-xl border border-moon/40 bg-moon/10 p-3 text-center">
            <p className="text-sm">Mã vào lại cho {s.seats.find((p) => p.id === issued.seat)?.name} (dùng một lần, 10 phút):</p>
            <p className="tabular text-4xl font-title tracking-[0.3em]">{issued.code}</p>
            <p className="text-xs text-muted">Người chơi vào trang chủ → “Vào lại bằng mã”. Thiết bị cũ sẽ mất quyền truy cập.</p>
          </div>
        )}
        {err && <Alert kind="error">{err}</Alert>}
      </Card>
    </div>
  );
}
