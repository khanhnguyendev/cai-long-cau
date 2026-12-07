'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChevronLeft, FlaskConical, KeyRound, Moon, Sparkles, Tv, UserRound } from 'lucide-react';
import { api } from '@/platform/client/api';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { Alert, Button, Card, Field, Segmented, inputCls } from '@/platform/ui/ui';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  async function create(demo: boolean) {
    setBusy(demo ? 'demo' : 'create');
    setErr(null);
    try {
      await ensureSession();
      const r = await api<{ code: string }>('/api/werewolf/rooms', { method: 'POST', body: { nightMode: mode, demo } });
      router.push(`/werewolf/r/${r.code}/gm`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi');
      setBusy(null);
    }
  }

  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-lg flex-col gap-5 pt-4">
      <Link href="/" className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 text-sm font-semibold text-muted hover:text-fg">
        <ChevronLeft className="size-5" aria-hidden />
        CLC
      </Link>
      <header className="text-center">
        <div className="mx-auto mb-3 grid size-16 place-items-center rounded-2xl bg-surface-2">
          <Moon className="size-9 text-moon" aria-hidden />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">Ma Sói</h1>
        <p className="mt-1 text-muted">Ngồi cùng nhau, chơi trên điện thoại. Không cần thẻ bài.</p>
      </header>

      {err && <Alert kind="error">{err}</Alert>}

      <Card title="Vào phòng">
        <div className="space-y-3">
          <Field id="code" label="Mã phòng" hint="6 ký tự, xem trên màn hình chung hoặc quét mã QR.">
            <input
              id="code"
              className={`${inputCls} text-center text-2xl font-bold tracking-[0.3em] uppercase`}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="ABC123"
              value={clean}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={<UserRound className="size-5" aria-hidden />} disabled={clean.length < 6} onClick={() => router.push(`/werewolf/r/${clean}/play`)}>
              Người chơi
            </Button>
            <Button variant="secondary" icon={<Tv className="size-5" aria-hidden />} disabled={clean.length < 6} onClick={() => router.push(`/werewolf/r/${clean}/screen`)}>
              Màn hình TV
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Tạo phòng (quản trò)">
        <div className="space-y-3">
          <p className="text-sm text-muted">Chế độ ban đêm (không đổi được sau khi bắt đầu):</p>
          <Segmented
            label="Chế độ ban đêm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'manual', label: 'Thủ công' },
              { value: 'auto', label: 'Tự động' },
            ]}
          />
          <p className="text-xs text-muted">
            {mode === 'manual'
              ? 'Quản trò gọi từng vai và nhập hành động trên điện thoại của mình.'
              : 'Mỗi vai tự hành động trên điện thoại; kết quả được tính tự động.'}
          </p>
          <Button className="w-full" size="lg" loading={busy === 'create'} icon={<Sparkles className="size-5" aria-hidden />} onClick={() => create(false)}>
            Tạo phòng mới
          </Button>
          <Button className="w-full" variant="secondary" loading={busy === 'demo'} icon={<FlaskConical className="size-5" aria-hidden />} onClick={() => create(true)}>
            Chế độ thử (8 người chơi mẫu)
          </Button>
        </div>
      </Card>

      <Button variant="ghost" icon={<KeyRound className="size-5" aria-hidden />} onClick={() => router.push('/werewolf/rejoin')}>
        Vào lại bằng mã từ quản trò
      </Button>
    </main>
  );
}
