import 'server-only';
import { randomBytes } from 'node:crypto';
import { HttpError } from '@/platform/server/auth';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { T } from './tables';

/**
 * One referee per match (table badminton_tour_referees, see migration 0010). The newest
 * assignment always replaces the previous one: a new QR or a new email revokes whoever had the
 * match, because their device id or email no longer matches the row.
 */
export interface RefereeRow {
  match_id: string;
  email: string | null;
  qr_token: string | null;
  device: string | null;
  name: string | null;
  updated_at: string;
}

const COLS = 'match_id,email,qr_token,device,name,updated_at';
const dbError = () => new HttpError(500, 'Lỗi cơ sở dữ liệu.');

export async function listReferees(tid: string): Promise<RefereeRow[]> {
  const { data, error } = await supabaseAdmin().from(T.referees).select(COLS).eq('tournament_id', tid);
  if (error) throw dbError();
  return (data ?? []) as RefereeRow[];
}

/** Matches this device (QR) or this signed-in account (email) referees. */
export async function refereeMatches(tid: string, device: string | null, email: string | null): Promise<RefereeRow[]> {
  if (!device && !email) return [];
  // device is hex from our own signed cookie; the email is quoted for PostgREST's or() syntax
  const ors = [device && `device.eq.${device}`, email && `email.eq."${email.replace(/["\\]/g, '')}"`].filter(Boolean).join(',');
  const { data, error } = await supabaseAdmin().from(T.referees).select(COLS).eq('tournament_id', tid).or(ors);
  if (error) throw dbError();
  return (data ?? []) as RefereeRow[];
}

async function put(tid: string, matchId: string, fields: Partial<RefereeRow>, by: string) {
  const row = { tournament_id: tid, match_id: matchId, email: null, qr_token: null, device: null, name: null, ...fields, assigned_by: by, updated_at: new Date().toISOString() };
  const { error } = await supabaseAdmin().from(T.referees).upsert(row, { onConflict: 'tournament_id,match_id' });
  if (error) throw dbError();
}

export const assignEmail = (tid: string, matchId: string, email: string, by: string) => put(tid, matchId, { email }, by);

/** A fresh single-use QR token for the match; whoever held the match loses it now. */
export async function newQr(tid: string, matchId: string, by: string): Promise<string> {
  const token = randomBytes(18).toString('base64url');
  await put(tid, matchId, { qr_token: token }, by);
  return token;
}

export async function clearReferee(tid: string, matchId: string) {
  const { error } = await supabaseAdmin().from(T.referees).delete().eq('tournament_id', tid).eq('match_id', matchId);
  if (error) throw dbError();
}

/**
 * Scan a QR: atomically swap the token for this device, so a second scan of the same code
 * (or a scan of a code the admin already replaced) finds nothing.
 */
export async function claimQr(tid: string, matchId: string, token: string, device: string, name: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from(T.referees)
    .update({ qr_token: null, device, name, updated_at: new Date().toISOString() })
    .eq('tournament_id', tid)
    .eq('match_id', matchId)
    .eq('qr_token', token)
    .select('match_id');
  if (error) throw dbError();
  return (data ?? []).length === 1;
}

export const validEmail = (v: unknown): v is string => typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const validToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(v);

/** A referee's typed name: trimmed, single spaces, 1–40 characters. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= 40 ? s : null;
}
