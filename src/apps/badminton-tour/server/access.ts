import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from '@/platform/server/auth';
import { getAdminUser, isAdminEmail } from '@/platform/server/admin';
import { getSessionUser } from '@/platform/server/userSession';
import type { Role } from '../engine';
import type { TournamentRow } from './store';
import { refereeMatches } from './referees';

/**
 * Who may change a tournament:
 *   admin   — signed-in Google account listed in clc_admins (same as the hub's /admin)
 *   referee — per match (server/referees.ts): the Google account an admin assigned, or the
 *             device that scanned the match's single-use QR. That device holds an HttpOnly
 *             cookie with its id, signed with the tournament's referee_secret (24 h).
 * Reading is public.
 */
export type Caller =
  | { role: 'admin'; actor: string }
  /** matches: match id → actor recorded in the log ("referee:<name or email>"). */
  | { role: 'referee'; matches: Map<string, string> };

export interface Identity {
  caller: Caller | null;
  /** Signed-in Google email, if any (shown on the referee page so people see which account they used). */
  email: string | null;
  /** Referee device id from the cookie, if any. */
  device: string | null;
}

const REF_TTL_S = 24 * 60 * 60;
const cookieName = (tid: string) => `bt_ref_${tid.replace(/-/g, '').slice(0, 16)}`;

const sign = (row: TournamentRow, device: string, exp: number) => createHmac('sha256', row.referee_secret).update(`${row.id}.${device}.${exp}`).digest('base64url');

function readCookie(req: Request, name: string): string | null {
  const m = (req.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** This browser's referee device id, if its cookie is present and genuine. */
export function deviceOf(req: Request, row: TournamentRow): string | null {
  const v = readCookie(req, cookieName(row.id));
  if (!v) return null;
  const [device, expS, sig] = v.split('.');
  const exp = Number(expS);
  if (!device || !/^[0-9a-f]{12,32}$/.test(device) || !sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return null;
  const want = Buffer.from(sign(row, device, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? device : null;
}

export const newDevice = () => randomBytes(8).toString('hex');

/** Set-Cookie for a device that just scanned a QR (keeps its id if it already had one). */
export function refereeCookie(req: Request, row: TournamentRow, device: string): string {
  const exp = Math.floor(Date.now() / 1000) + REF_TTL_S;
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(row.id)}=${device}.${exp}.${sign(row, device, exp)}; Max-Age=${REF_TTL_S}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function clearRefereeCookie(row: TournamentRow): string {
  return `${cookieName(row.id)}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`;
}

export async function identify(req: Request, row: TournamentRow): Promise<Identity> {
  const user = await getSessionUser();
  const device = deviceOf(req, row);
  if (user && (await isAdminEmail(user.email))) return { caller: { role: 'admin', actor: `admin:${user.email}` }, email: user.email, device };
  const rows = await refereeMatches(row.id, device, user?.email ?? null);
  const matches = new Map<string, string>();
  for (const r of rows) {
    if (r.email && r.email === user?.email) matches.set(r.match_id, `referee:${r.email}`);
    else if (r.device && r.device === device) matches.set(r.match_id, `referee:${r.name ?? '?'}`);
  }
  return { caller: matches.size ? { role: 'referee', matches } : null, email: user?.email ?? null, device };
}

/** Who sends this event, as the engine sees it; refuses referees outside their own matches. */
export async function requireEventCaller(req: Request, row: TournamentRow, matchId: string | null): Promise<{ role: Role; actor: string }> {
  const { caller } = await identify(req, row);
  if (!caller) throw new HttpError(401, 'not_referee');
  if (caller.role === 'admin') return caller;
  const actor = matchId ? caller.matches.get(matchId) : undefined;
  if (!actor) throw new HttpError(403, 'not_referee');
  return { role: 'referee', actor };
}

export async function requireAdminCaller(): Promise<{ role: 'admin'; actor: string }> {
  const admin = await getAdminUser();
  if (!admin) throw new HttpError(403, 'Cần đăng nhập bằng tài khoản quản trị.');
  return { role: 'admin', actor: `admin:${admin.email}` };
}

/** Small per-instance limiter for QR scans (10 per minute per IP and tournament). */
const attempts = new Map<string, { n: number; reset: number }>();
export function limitClaims(req: Request, tid: string) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const key = `${tid}|${ip}`;
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) {
    if (attempts.size > 5000) attempts.clear();
    attempts.set(key, { n: 1, reset: now + 60_000 });
    return;
  }
  if (++a.n > 10) throw new HttpError(429, 'Thử quá nhiều lần, hãy đợi 1 phút.');
}
