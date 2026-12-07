'use client';
import { useActionState } from 'react';
import { KeyRound } from 'lucide-react';
import { Alert, Button, Card, Field, ToastProvider, inputCls } from '@/platform/ui/ui';
import { login } from '../server/actions';
import { SignBar, Window } from '../components/SignBar';

export function AdminFrame({ children, back = { href: '/', label: 'CLC' } }: { children: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <ToastProvider>
      <Window>
        <SignBar back={back}>
          <span className="font-title text-sm text-muted">Quản trị</span>
        </SignBar>
        <main className="flex w-full flex-1 flex-col gap-4 px-3 pb-8 pt-3 sm:px-6">{children}</main>
      </Window>
    </ToastProvider>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: null });
  return (
    <Card title="Đăng nhập quản trị" className="mx-auto mt-6 w-full max-w-sm">
      <form action={action} className="flex flex-col gap-4">
        <Field id="passcode" label="Mã quản trị" error={state.error ?? undefined} hint="Mã được đặt trong biến môi trường CLC_ADMIN_PASSCODE.">
          <input id="passcode" name="passcode" type="password" autoComplete="current-password" required className={inputCls} />
        </Field>
        <Button type="submit" loading={pending} icon={<KeyRound className="size-5" aria-hidden />}>
          Đăng nhập
        </Button>
      </form>
    </Card>
  );
}

export function NotConfigured() {
  return (
    <Alert kind="warn">
      Trang quản trị chưa bật. Cần đặt <code>CLC_ADMIN_PASSCODE</code> và các biến Supabase (xem README), rồi chạy migration{' '}
      <code>0003_clc_hub.sql</code>.
    </Alert>
  );
}
