import { NextResponse, type NextRequest } from 'next/server';
import { getSessionUser, supabaseServer } from '@/platform/server/userSession';
import { touchAccount } from '@/hub/server/account';

/** Google → Supabase → here with ?code: store the session cookie, record the account, go back. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const raw = url.searchParams.get('next') ?? '/';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
  const code = url.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL(`/me?error=login`, url.origin));

  const sb = await supabaseServer();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL(`/me?error=login`, url.origin));
  const user = await getSessionUser();
  if (user) await touchAccount(user);
  return NextResponse.redirect(new URL(next, url.origin));
}
