'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '@/platform/client/api';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { Alert, Button, Card, Field, inputCls } from '@/platform/ui/ui';

export default function Rejoin() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [digits, setDigits] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await ensureSession();
      const r = await api<{ code: string }>('/api/werewolf/rejoin', { method: 'POST', body: { code, rejoinCode: digits } });
      router.push(`/werewolf/r/${r.code}/play`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Lỗi');
      setBusy(false);
    }
  }

  return (
    <main className="safe-pad mx-auto max-w-lg pt-10">
      <h1 className="mb-4 border-b border-line pb-2 font-display text-5xl">Ma Sói</h1>
      <Card title="Vào lại bằng mã">
        <form className="space-y-4" onSubmit={submit}>
          <p className="text-sm text-muted">Đổi sang thiết bị khác? Xin quản trò một mã vào lại (dùng một lần, hết hạn sau 10 phút).</p>
          <Field id="room" label="Mã phòng">
            <input id="room" className={`${inputCls} uppercase`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" required />
          </Field>
          <Field id="digits" label="Mã vào lại (6 số)">
            <input id="digits" className={`${inputCls} tracking-[0.3em]`} inputMode="numeric" value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" required />
          </Field>
          {err && <Alert kind="error">{err}</Alert>}
          <Button type="submit" className="w-full" loading={busy} icon={<KeyRound className="size-5" aria-hidden />}>
            Vào lại
          </Button>
        </form>
      </Card>
    </main>
  );
}
