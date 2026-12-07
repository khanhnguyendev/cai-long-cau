'use client';
import { ShieldAlert } from 'lucide-react';
import { Alert, Card, ToastProvider } from '@/platform/ui/ui';
import { SignBar, Window } from '../components/SignBar';
import { GoogleButton, SignOutButton } from '../components/auth';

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

/** Not an admin: sign in with Google, or say which account lacks the right. */
export function LoginForm({ email }: { email?: string }) {
  if (email) {
    return (
      <Card title="Không có quyền quản trị" className="mx-auto mt-6 w-full max-w-sm">
        <div className="flex flex-col gap-4">
          <p className="flex items-start gap-2 text-sm text-fg/80">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
            <span>
              Tài khoản <b className="break-all">{email}</b> chưa được cấp quyền. Nhờ một quản trị viên thêm email này trong Quản trị → Cài đặt.
            </span>
          </p>
          <SignOutButton />
        </div>
      </Card>
    );
  }
  return (
    <Card title="Đăng nhập quản trị" className="mx-auto mt-6 w-full max-w-sm">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">Dùng tài khoản Google đã được cấp quyền quản trị.</p>
        <GoogleButton next="/admin" />
      </div>
    </Card>
  );
}

export function NotConfigured() {
  return (
    <Alert kind="warn">
      Trang quản trị chưa bật. Cần đặt các biến Supabase (xem README) và chạy migration <code>0003_clc_hub.sql</code>, <code>0004_clc_accounts.sql</code>.
    </Alert>
  );
}
