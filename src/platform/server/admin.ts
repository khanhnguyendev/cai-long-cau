import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';
import { getSessionUser, type SessionUser } from './userSession';

/**
 * CLC admins: signed-in Google users whose email is in clc_admins (managed in the hub's /admin).
 * Shared here so apps can gate their admin screens without importing from src/hub.
 */
export async function isAdminEmail(email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from('clc_admins').select('email').eq('email', email.toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

/** The signed-in admin, or null (not signed in, or not an admin). */
export async function getAdminUser(): Promise<SessionUser | null> {
  const u = await getSessionUser();
  if (!u) return null;
  return (await isAdminEmail(u.email)) ? u : null;
}
