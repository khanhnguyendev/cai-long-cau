'use client';
import { createBrowserClient } from '@supabase/ssr';

/** Cookie-based browser client for the Google sign-in (the hub's identity). */
function client() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}

/** Leave for Google, come back to `next` (a path on this site). */
export async function signInWithGoogle(next: string) {
  const back = new URL('/auth/callback', location.origin);
  back.searchParams.set('next', next.startsWith('/') && !next.startsWith('//') ? next : '/');
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: back.toString(), queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  await client().auth.signOut({ scope: 'local' });
}
