import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** Keeps the Google session cookie fresh on hub pages (server components cannot write cookies). */
export async function proxy(request: NextRequest) {
  // Supabase sends the OAuth ?code to the Site URL when our redirectTo isn't in its allow-list.
  // Finish the sign-in anyway: hand the code to /auth/callback, then come back to this page.
  const code = request.nextUrl.searchParams.get('code');
  if (code && /^[\w-]{8,200}$/.test(code)) {
    const back = request.nextUrl.clone();
    back.searchParams.delete('code');
    const cb = new URL('/auth/callback', request.nextUrl.origin);
    cb.searchParams.set('code', code);
    cb.searchParams.set('next', back.pathname + back.search);
    return NextResponse.redirect(cb);
  }

  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // No session cookie: nothing to refresh.
  if (!url || !key || !request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) return response;

  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getClaims();
  return response;
}

export const config = {
  matcher: ['/', '/me', '/events/:path*', '/admin/:path*'],
};
