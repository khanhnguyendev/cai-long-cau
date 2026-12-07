import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let admin: SupabaseClient | null = null;

export function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) throw new Error('Thiếu biến môi trường NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  return { url, service };
}

/** Service-role client. Server only — bypasses RLS. Never import from client code. */
export function supabaseAdmin(): SupabaseClient {
  if (!admin) {
    const { url, service } = env();
    admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return admin;
}
