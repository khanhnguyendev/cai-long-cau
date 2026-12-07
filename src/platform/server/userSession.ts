import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/**
 * Signed-in (Google) user of the CLC hub, from the cookie session written by @supabase/ssr.
 * Separate from the per-device anonymous session the games use (localStorage "clc-auth").
 */
export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export function sessionConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Cookie-bound Supabase client for server components, actions and route handlers. */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server components cannot write cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (!sessionConfigured()) return null;
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.getClaims();
  const c = data?.claims as Record<string, unknown> | undefined;
  if (error || !c?.sub || c.is_anonymous || typeof c.email !== 'string' || !c.email) return null;
  const meta = (c.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    id: String(c.sub),
    email: c.email.toLowerCase(),
    name: str(meta.full_name) ?? str(meta.name),
    avatarUrl: str(meta.avatar_url) ?? str(meta.picture),
  };
}
