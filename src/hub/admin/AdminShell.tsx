'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { ChevronLeft, KeyRound } from 'lucide-react';
import { Alert, Button, Card, Field, ToastProvider, inputCls } from '@/platform/ui/ui';
import { login } from '../server/actions';

export function AdminFrame({ children, back = { href: '/', label: 'CLC' } }: { children: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <ToastProvider>
      <main className="safe-pad mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 pt-3">
        <Link href={back.href} className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 text-sm font-semibold text-muted hover:text-fg">
          <ChevronLeft className="size-5" aria-hidden />
          {back.label}
        </Link>
        {children}
      </main>
    </ToastProvider>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: null });
  return (
    <Card title="Đăng nhập quản trị" className="mx-auto w-full max-w-sm">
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
