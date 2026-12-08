import 'server-only';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from '@/platform/server/auth';
import { getAdminUser } from '@/platform/server/admin';
import type { Role } from '../engine';
import type { TournamentRow } from './store';

/**
 * Who may change a tournament:
 *   admin   — signed-in Google account listed in clc_admins (same as the hub's /admin)
 *   referee — a device that entered the tournament's PIN; it gets an HttpOnly cookie signed with
 *             the tournament's referee_secret (12 h). Changing the PIN rotates the secret.
 * Reading is public.
 */
export interface Caller {
  role: Role;
  actor: string;
}

const REF_TTL_S = 12 * 60 * 60;
const cookieName = (tid: string) => `bt_ref_${tid.replace(/-/g, '').slice(0, 16)}`;

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(pin, salt, 32).toString('hex')}`;
}

export function checkPin(pin: string, stored: string | null): boolean {
  if (!stored) return false;
  const [kind, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const a = scryptSync(pin, Buffer.from(salt, 'hex'), 32);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{4,8}$/.test(pin);

const sign = (row: TournamentRow, device: string, exp: number) => createHmac('sha256', row.referee_secret).update(`${row.id}.${device}.${exp}`).digest('base64url');

function readCookie(req: Request, name: string): string | null {
  const m = (req.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function refereeDevice(req: Request, row: TournamentRow): string | null {
  const v = readCookie(req, cookieName(row.id));
  if (!v || !row.referee_pin_hash) return null;
  const [device, expS, sig] = v.split('.');
  const exp = Number(expS);
  if (!device || !sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return null;
  const want = Buffer.from(sign(row, device, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? device : null;
}

/** Set-Cookie header for a referee device that just entered the right PIN. */
export function refereeCookie(req: Request, row: TournamentRow): string {
  const device = randomBytes(6).toString('hex');
  const exp = Math.floor(Date.now() / 1000) + REF_TTL_S;
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(row.id)}=${device}.${exp}.${sign(row, device, exp)}; Max-Age=${REF_TTL_S}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function clearRefereeCookie(row: TournamentRow): string {
  return `${cookieName(row.id)}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`;
}

export async function callerOf(req: Request, row: TournamentRow): Promise<Caller | null> {
  const admin = await getAdminUser();
  if (admin) return { role: 'admin', actor: `admin:${admin.email}` };
  const device = refereeDevice(req, row);
  if (device) return { role: 'referee', actor: `referee:${device}` };
  return null;
}

export async function requireCaller(req: Request, row: TournamentRow): Promise<Caller> {
  const c = await callerOf(req, row);
  if (!c) throw new HttpError(401, 'Cần mã PIN trọng tài hoặc tài khoản quản trị.');
  return c;
}

export async function requireAdminCaller(): Promise<Caller> {
  const admin = await getAdminUser();
  if (!admin) throw new HttpError(403, 'Cần đăng nhập bằng tài khoản quản trị.');
  return { role: 'admin', actor: `admin:${admin.email}` };
}

/** Small per-instance limiter for PIN attempts (6 per minute per IP and tournament). */
const attempts = new Map<string, { n: number; reset: number }>();
export function limitPinAttempts(req: Request, tid: string) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const key = `${tid}|${ip}`;
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) {
    if (attempts.size > 5000) attempts.clear();
    attempts.set(key, { n: 1, reset: now + 60_000 });
    return;
  }
  if (++a.n > 6) throw new HttpError(429, 'Nhập sai quá nhiều lần, hãy thử lại sau 1 phút.');
}
