import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const cache = new Map<string, { uid: string; exp: number }>();

/** Verify the caller's Supabase access token (anonymous sign-in) and return its user id. */
export async function requireUid(req: Request): Promise<string> {
  const h = req.headers.get('authorization') ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw new HttpError(401, 'Chưa đăng nhập thiết bị.');
  const hit = cache.get(token);
  const nowSec = Date.now() / 1000;
  if (hit && hit.exp > nowSec + 5) return hit.uid;
  const { data, error } = await supabaseAdmin().auth.getClaims(token);
  if (error || !data?.claims?.sub) throw new HttpError(401, 'Phiên đăng nhập không hợp lệ.');
  const uid = String(data.claims.sub);
  const exp = Number(data.claims.exp ?? nowSec + 60);
  if (cache.size > 2000) cache.clear();
  cache.set(token, { uid, exp });
  return uid;
}
