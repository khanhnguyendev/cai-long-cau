'use client';
import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '@/platform/client/api';
import { Button, inputCls } from '@/platform/ui/ui';

interface Msg {
  id: number;
  seat_id: number;
  name: string;
  body: string;
  created_at: string;
}

/** Chat visible only to dead players (and the GM). */
export function DeadChat({ code, as, seat, ping, canWrite }: { code: string; as: 'gm' | 'player'; seat: number | null; ping: number; canWrite: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const qs = `as=${as}${seat !== null ? `&seat=${seat}` : ''}`;
  useEffect(() => {
    api<{ messages: Msg[] }>(`/api/werewolf/rooms/${code}/dead-chat?${qs}`).then((r) => setMsgs(r.messages)).catch(() => {});
  }, [code, qs, ping]);
  return (
    <div className="flex flex-col gap-3">
      <ol className="space-y-2" aria-live="polite">
        {msgs.length === 0 && <li className="text-sm text-muted">Chưa có tin nhắn. Chỉ người đã chết thấy được khung này.</li>}
        {msgs.map((m) => (
          <li key={m.id} className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="text-xs font-semibold text-moon">{m.name}</p>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </li>
        ))}
      </ol>
      {canWrite && (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            setBusy(true);
            try {
              await api(`/api/werewolf/rooms/${code}/dead-chat`, { method: 'POST', body: { as, seat: seat ?? undefined, body: text } });
              setText('');
              const r = await api<{ messages: Msg[] }>(`/api/werewolf/rooms/${code}/dead-chat?${qs}`);
              setMsgs(r.messages);
            } finally {
              setBusy(false);
            }
          }}
        >
          <input aria-label="Tin nhắn" className={inputCls} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Nhắn cho người đã chết…" />
          <Button type="submit" loading={busy} aria-label="Gửi" icon={<Send className="size-5" aria-hidden />} />
        </form>
      )}
    </div>
  );
}
