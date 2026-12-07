'use client';
import { EyeOff, Send, Tv } from 'lucide-react';
import type { GMView } from '@/apps/werewolf/engine/projections';
import { recapFor } from '@/apps/werewolf/engine/recap';
import { Button, Card, SwitchRow } from '@/platform/ui/ui';
import { RecapCard } from '@/apps/werewolf/components/shared';
import type { GmAct } from './GMApp';

export function RecapsPanel({ g, act }: { g: GMView; act: GmAct }) {
  const s = g.state;
  const keys = [...new Set(g.recaps.map((r) => r.key))];
  return (
    <div className="space-y-4">
      <Card title="Hiển thị">
        <p className="mb-2 text-sm text-muted">Không có gì tự hiện lên TV hay điện thoại trừ khi bạn bấm nút (hoặc bật tự hiện).</p>
        <SwitchRow label="Tự hiện bản tóm tắt" checked={s.settings.autoShowRecaps} onChange={(v) => act({ type: 'update_settings', patch: { autoShowRecaps: v } })} />
      </Card>
      {keys.length === 0 && <p className="text-sm text-muted">Chưa có bản tóm tắt nào. Bản tóm tắt đêm xuất hiện khi trời sáng.</p>}
      {keys.map((key) => {
        const vis = s.recaps[key] ?? { tv: false, players: false };
        const pub = recapFor(s, key, false);
        const priv = g.recaps.find((r) => r.key === key && !r.title.includes('đến hiện tại')) ?? g.recaps.find((r) => r.key === key)!;
        const canPublish = key !== 'game' || s.phase === 'end';
        return (
          <div key={key} className="space-y-2">
            {canPublish && pub && (
              <RecapCard
                recap={{ ...pub, title: `${pub.title} — bản công khai` }}
                actions={
                  <>
                    <Button size="sm" variant={vis.tv ? 'primary' : 'secondary'} icon={<Tv className="size-4" aria-hidden />} onClick={() => act({ type: 'recap_set', key, tv: !vis.tv })}>
                      {vis.tv ? 'Đang chiếu TV' : 'Chiếu lên TV'}
                    </Button>
                    <Button size="sm" variant={vis.players ? 'primary' : 'secondary'} icon={<Send className="size-4" aria-hidden />} onClick={() => act({ type: 'recap_set', key, players: !vis.players })}>
                      {vis.players ? 'Đã gửi' : 'Gửi người chơi'}
                    </Button>
                    {(vis.tv || vis.players) && (
                      <Button size="sm" variant="ghost" icon={<EyeOff className="size-4" aria-hidden />} onClick={() => act({ type: 'recap_set', key, tv: false, players: false })}>
                        Ẩn
                      </Button>
                    )}
                  </>
                }
              />
            )}
            <details className="rounded-2xl border border-line bg-surface/60 p-3">
              <summary className="cursor-pointer text-sm font-semibold">Bản riêng của quản trò (mọi hành động)</summary>
              <div className="mt-3">
                <RecapCard recap={priv} />
              </div>
            </details>
          </div>
        );
      })}
    </div>
  );
}
