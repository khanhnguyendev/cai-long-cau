'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
const RT_COOKIE = 'clc_rt';

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function writeCookie(name: string, value: string | null) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  if (value === null) document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
  else document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${60 * 60 * 24 * 30}; Path=/; SameSite=Lax${secure}`;
}

export function supabaseBrowser(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Thiếu NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY');
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'clc-auth' },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  // Mirror the refresh token into a cookie so the seat survives a cleared localStorage.
  client.auth.onAuthStateChange((_e, session) => {
    if (session?.refresh_token) writeCookie(RT_COOKIE, session.refresh_token);
  });
  return client;
}

let ensuring: Promise<string> | null = null;

/** Returns a valid access token, restoring (localStorage → cookie) or creating an anonymous session. */
export function ensureSession(): Promise<string> {
  if (ensuring) return ensuring;
  ensuring = (async () => {
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session.access_token;
    const rt = readCookie(RT_COOKIE);
    if (rt) {
      const r = await sb.auth.refreshSession({ refresh_token: rt });
      if (r.data.session) return r.data.session.access_token;
    }
    const r = await sb.auth.signInAnonymously();
    if (r.error || !r.data.session) throw new Error('Không thể đăng nhập ẩn danh. Hãy bật "Anonymous sign-ins" trong Supabase.');
    return r.data.session.access_token;
  })().finally(() => {
    setTimeout(() => (ensuring = null), 0);
  });
  return ensuring;
}

export async function accessToken(): Promise<string> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.access_token;
  return ensureSession();
}
