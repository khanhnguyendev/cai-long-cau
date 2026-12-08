'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, ViewTransition } from 'react';
import { ChevronLeft, FlaskConical, KeyRound, Moon, Sparkles, Tv, UserRound } from 'lucide-react';
import { api } from '@/platform/client/api';
import { ensureSession } from '@/platform/client/supabaseBrowser';
import { Alert, Button, Card, Field, Segmented, inputCls } from '@/platform/ui/ui';
import { GoogleButton, SignOutButton } from '@/platform/ui/auth';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  // The Google account on this browser: needed to create a real room (undefined while loading).
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const loadAccount = useCallback(
    () =>
      fetch('/api/werewolf/rooms', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d: { email?: string | null }) => setEmail(d.email ?? null), () => setEmail(null)),
    [],
  );
  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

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
    <main className="safe-pad mx-auto flex min-h-dvh max-w-lg flex-col gap-5 pt-3">
      <Link href="/" className="-ml-1 inline-flex min-h-11 w-fit items-center gap-1 rounded-full bg-surface-2 pl-2 pr-3.5 text-sm font-semibold text-muted transition-colors duration-150 hover:bg-surface-3 hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden />
        CLC
      </Link>
      <ViewTransition name="space-werewolf" share="morph" default="none">
        <header className="space space-werewolf flex min-h-48 flex-col justify-between gap-6 rounded-[20px] p-5 sm:p-6">
          <Moon className="size-5 text-white/75" aria-hidden />
          <span>
            <h1 className="font-display text-[3.25rem] leading-none">Ma Sói</h1>
            <p className="mt-2 max-w-[34ch] text-sm text-white/75">Ngồi cùng nhau, chơi trên điện thoại. Không cần thẻ bài.</p>
          </span>
        </header>
      </ViewTransition>

      {err && <Alert kind="error">{err}</Alert>}

      <Card title="Vào phòng">
        <div className="space-y-3">
          <Field id="code" label="Mã phòng" hint="6 ký tự, xem trên màn hình chung hoặc quét mã QR.">
            <input
              id="code"
              className={`${inputCls} text-center font-title text-3xl tracking-[0.3em] uppercase`}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="ABC123"
              value={clean}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button className="whitespace-nowrap" icon={<UserRound className="size-5" aria-hidden />} disabled={clean.length < 6} onClick={() => router.push(`/werewolf/r/${clean}/play`)}>
              Người chơi
            </Button>
            <Button variant="secondary" className="whitespace-nowrap" icon={<Tv className="size-5" aria-hidden />} disabled={clean.length < 6} onClick={() => router.push(`/werewolf/r/${clean}/screen`)}>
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
          {email === undefined ? (
            <Button className="w-full" size="lg" loading disabled aria-label="Đang kiểm tra tài khoản">
              Tạo phòng mới
            </Button>
          ) : email ? (
            <>
              <Button className="w-full" size="lg" loading={busy === 'create'} icon={<Sparkles className="size-5" aria-hidden />} onClick={() => create(false)}>
                Tạo phòng mới
              </Button>
              <Button className="w-full" variant="secondary" loading={busy === 'demo'} icon={<FlaskConical className="size-5" aria-hidden />} onClick={() => create(true)}>
                Chế độ thử (8 người chơi mẫu)
              </Button>
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span className="min-w-0 truncate">
                  Tài khoản <b className="font-semibold text-fg/80">{email}</b>
                </span>
                <SignOutButton label="Đổi tài khoản" onDone={loadAccount} />
              </div>
            </>
          ) : (
            <div className="space-y-2 rounded-xl bg-surface-2/60 p-3">
              <p className="text-sm text-muted">Đăng nhập Google để tạo phòng hoặc chơi thử. Người chơi và màn hình TV không cần đăng nhập.</p>
              <GoogleButton label="Đăng nhập bằng Google" />
            </div>
          )}
        </div>
      </Card>

      <Button variant="ghost" icon={<KeyRound className="size-5" aria-hidden />} onClick={() => router.push('/werewolf/rejoin')}>
        Vào lại bằng mã từ quản trò
      </Button>
    </main>
  );
}
