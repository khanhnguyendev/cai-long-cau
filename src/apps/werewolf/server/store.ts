import { T } from '@/apps/werewolf/server/tables';
import 'server-only';
import { apply, type Action } from '@/apps/werewolf/engine/game';
import type { Actor, GameState } from '@/apps/werewolf/engine/types';
import { HttpError } from '@/platform/server/auth';
import { broadcastChanges } from './broadcast';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

export const ROOM_TTL_MS = 12 * 60 * 60 * 1000;

export interface RoomRow {
  id: string;
  code: string;
  gm_uid: string;
  is_demo: boolean;
  state: GameState;
  version: number;
  last_activity_at: string;
}

export interface MemberRow {
  id: number;
  room_id: string;
  uid: string | null;
  kind: 'gm' | 'screen' | 'player';
  seat_id: number | null;
}

export type Caller =
  | { kind: 'gm'; uid: string }
  | { kind: 'screen'; uid: string }
  | { kind: 'player'; uid: string; seat: number; demo: boolean };

export function cryptoRng(): () => number {
  return () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

export function normCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export async function loadRoom(code: string): Promise<RoomRow> {
  const { data, error } = await supabaseAdmin()
    .from(T.rooms)
    .select('id, code, gm_uid, is_demo, state, version, last_activity_at')
    .eq('code', normCode(code))
    .maybeSingle();
  if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  if (!data) throw new HttpError(404, 'Không tìm thấy phòng.');
  if (Date.now() - new Date(data.last_activity_at).getTime() > ROOM_TTL_MS) throw new HttpError(410, 'Phòng đã hết hạn.');
  return data as RoomRow;
}

export async function membersOf(roomId: string, uid: string): Promise<MemberRow[]> {
  const { data, error } = await supabaseAdmin()
    .from(T.members)
    .select('id, room_id, uid, kind, seat_id')
    .eq('room_id', roomId)
    .eq('uid', uid);
  if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  return (data ?? []) as MemberRow[];
}

/**
 * Resolve who is calling, as which audience. `as` is what the client claims;
 * we only accept it if a matching membership exists.
 */
export async function resolveCaller(room: RoomRow, uid: string, as: string | null, seat: number | null): Promise<Caller> {
  const mine = await membersOf(room.id, uid);
  const isGm = mine.some((m) => m.kind === 'gm');
  if (as === 'gm') {
    if (!isGm) throw new HttpError(403, 'Bạn không phải quản trò của phòng này.');
    return { kind: 'gm', uid };
  }
  if (as === 'screen') {
    if (!mine.some((m) => m.kind === 'screen') && !isGm) throw new HttpError(403, 'Thiết bị chưa được đăng ký làm màn hình chung.');
    return { kind: 'screen', uid };
  }
  // player
  const p = mine.find((m) => m.kind === 'player');
  if (p && p.seat_id !== null) return { kind: 'player', uid, seat: p.seat_id, demo: false };
  if (p) throw new HttpError(403, KICKED);
  if (isGm && room.is_demo && seat !== null && room.state.seats.some((x) => x.id === seat && x.bot)) {
    return { kind: 'player', uid, seat, demo: true };
  }
  throw new HttpError(403, 'Thiết bị này chưa có chỗ trong phòng.');
}

/** A player row without a seat marks a device the GM removed: it may not join again. */
export const KICKED = 'Quản trò đã mời bạn ra khỏi phòng này.';

export function actorOf(c: Caller): Actor {
  if (c.kind === 'gm') return { kind: 'gm' };
  if (c.kind === 'player') return { kind: 'player', seat: c.seat };
  return { kind: 'system' };
}

export interface MutateResult {
  room: RoomRow;
  error?: string;
  warnings?: string[];
  changed: boolean;
}

type Step = (state: GameState, now: number, rng: () => number) => { state: GameState; error?: string; warnings?: string[] };

/** Apply an engine action with optimistic concurrency (version CAS) and broadcast pings. */
export function mutate(code: string, action: Action, actor: Actor, opts: { touch?: boolean } = {}) {
  return mutateWith(code, (st, now, rng) => apply(st, action, actor, now, rng), opts);
}

export async function mutateWith(code: string, step: Step, opts: { touch?: boolean } = {}): Promise<MutateResult> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const room = await loadRoom(code);
    const now = Date.now();
    const r = step(room.state, now, cryptoRng());
    if (r.error || r.warnings) return { room, error: r.error, warnings: r.warnings, changed: false };
    if (r.state === room.state || JSON.stringify(r.state) === JSON.stringify(room.state)) {
      return { room, changed: false };
    }
    const patch: Record<string, unknown> = { state: r.state, version: room.version + 1 };
    if (opts.touch !== false) patch.last_activity_at = new Date(now).toISOString();
    const { data, error } = await supabaseAdmin()
      .from(T.rooms)
      .update(patch)
      .eq('id', room.id)
      .eq('version', room.version)
      .select('id');
    if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
    if (data && data.length === 1) {
      const next = { ...room, state: r.state, version: room.version + 1 };
      await broadcastChanges(room, next).catch((e) => console.error('broadcast failed', e));
      return { room: next, changed: true };
    }
    // version conflict → retry
  }
  throw new HttpError(409, 'Có xung đột, vui lòng thử lại.');
}
