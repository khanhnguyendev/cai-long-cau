'use client';
import { ShieldAlert } from 'lucide-react';
import { GoogleButton, SignOutButton } from '@/platform/ui/auth';
import { useT } from '../client/i18n';

/**
 * Sign in right here instead of sending the visitor to the home page.
 * Not signed in: why + "Sign in with Google" (back to this page).
 * Signed in without admin rights: which account it is, how to get the right, and sign out to switch.
 */
export function AdminSignIn({ why, email, onSignedOut }: { why: string; email: string | null; onSignedOut: () => unknown }) {
  const t = useT();
  if (email) {
    const [before, after] = t('auth.notAdmin', { email: '\u0000' }).split('\u0000');
    return (
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-raised">
        <p className="flex items-start gap-2 text-sm text-fg/80">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
          <span>
            {before}
            <b className="break-all">{email}</b>
            {after}
          </span>
        </p>
        <SignOutButton onDone={onSignedOut} label={t('auth.switch')} className="-ml-2" />
      </section>
    );
  }
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-raised">
      <p className="text-sm text-muted">{why}</p>
      <GoogleButton label={t('ref.signIn')} errorLabel={t('auth.failed')} />
    </section>
  );
}
