import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { getSessionUser, type SessionUser } from '@/platform/server/userSession';
import { hubConfigured } from './data';

export type AccountStatus = 'new' | 'pending' | 'approved' | 'rejected';

export interface Viewer extends SessionUser {
  isAdmin: boolean;
  status: AccountStatus;
  /** Claimed member (approved, or awaiting approval). */
  person: { id: string; name: string } | null;
  /** Name asked for when the member is not in the list yet. */
  requestedName: string | null;
}

interface AccountRow {
  status: AccountStatus;
  requested_name: string | null;
  person: { id: string; name: string } | null;
}

/** Create or refresh the account row after a Google sign-in. Keeps its status and claim. */
export async function touchAccount(u: SessionUser) {
  if (!hubConfigured()) return;
  await supabaseAdmin()
    .from('clc_accounts')
    .upsert({ user_id: u.id, email: u.email, display_name: u.name, avatar_url: u.avatarUrl, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
}

export async function isAdminEmail(email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from('clc_admins').select('email').eq('email', email.toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

/** The signed-in Google user with their CLC account, or null. Per request, never cached. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  await connection(); // per request: never part of a prerender
  if (!hubConfigured()) return null;
  const u = await getSessionUser();
  if (!u) return null;
  const db = supabaseAdmin();
  const [acc, admin] = await Promise.all([
    db.from('clc_accounts').select('status,requested_name,person:clc_people(id,name)').eq('user_id', u.id).maybeSingle(),
    isAdminEmail(u.email),
  ]);
  if (acc.error) throw new Error(acc.error.message);
  let row = acc.data as unknown as AccountRow | null;
  if (!row) {
    await touchAccount(u);
    row = { status: 'new', requested_name: null, person: null };
  }
  return { ...u, isAdmin: admin, status: row.status, person: row.person, requestedName: row.requested_name };
});

/** The member the viewer acts as, or an error message for why they can't yet. */
export function memberOf(v: Viewer | null): { personId: string } | { error: string } {
  if (!v) return { error: 'Cần đăng nhập Google' };
  if (v.status !== 'approved' || !v.person) {
    return { error: v.status === 'pending' ? 'Tài khoản đang chờ admin duyệt' : 'Hãy chọn tên thành viên của bạn trước (trang Tài khoản)' };
  }
  return { personId: v.person.id };
}
