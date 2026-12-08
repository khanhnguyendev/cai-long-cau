'use client';
import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button, cx, useToast } from './ui';
import { signInWithGoogle, signOut } from '@/platform/client/googleAuth';

/**
 * Google sign-in and sign-out buttons, shared by the hub and the apps so every screen that needs
 * an account can sign the visitor in right there instead of sending them to the home page.
 */

/** Google's "G", drawn in its four colours. */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** "Đăng nhập bằng Google", back to `next` afterwards (defaults to the current page). */
export function GoogleButton({
  next,
  className,
  size = 'lg',
  label = 'Đăng nhập bằng Google',
  errorLabel = 'Không đăng nhập được',
}: {
  next?: string;
  className?: string;
  size?: 'md' | 'lg';
  label?: string;
  errorLabel?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size={size}
      loading={busy}
      className={cx('w-full', className)}
      icon={<GoogleMark className="size-5" />}
      onClick={async () => {
        setBusy(true);
        try {
          await signInWithGoogle(next ?? location.pathname + location.search);
        } catch (e) {
          setBusy(false);
          toast(e instanceof Error ? e.message : errorLabel, 'error');
        }
      }}
    >
      {label}
    </Button>
  );
}

/** Sign out of the Google account, then `onDone` (the hub refreshes the route; apps reload their data). */
export function SignOutButton({ onDone, label = 'Đăng xuất', className }: { onDone: () => unknown; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cx('shrink-0 whitespace-nowrap', className)}
      loading={busy}
      icon={<LogOut className="size-4" aria-hidden />}
      onClick={async () => {
        setBusy(true);
        try {
          await signOut();
          await onDone();
        } finally {
          setBusy(false);
        }
      }}
    >
      {label}
    </Button>
  );
}
