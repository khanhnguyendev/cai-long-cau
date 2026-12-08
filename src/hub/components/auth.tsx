'use client';
import { useRouter } from 'next/navigation';
import { SignOutButton as PlatformSignOut } from '@/platform/ui/auth';

/** The buttons live in src/platform/ui/auth.tsx so apps can use them too. */
export { GoogleButton } from '@/platform/ui/auth';

/** Hub pages are server-rendered: refresh the route after signing out. */
export function SignOutButton() {
  const router = useRouter();
  return <PlatformSignOut onDone={() => router.refresh()} />;
}
