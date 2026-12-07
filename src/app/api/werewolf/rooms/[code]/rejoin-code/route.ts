import { T } from '@/apps/werewolf/server/tables';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { loadRoom, resolveCaller } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { hashCode } from '@/apps/werewolf/server/rejoin';

/** GM issues a one-time code (10 min) that moves a seat to a new device. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const b = await readBody<{ seat?: number }>(req);
    const room = await loadRoom(code);
    const c = await resolveCaller(room, uid, 'gm', null);
    if (c.kind !== 'gm') throw new HttpError(403, 'Chỉ quản trò.');
    const seat = room.state.seats.find((s) => s.id === b.seat);
    if (!seat || seat.bot) throw new HttpError(400, 'Chỗ ngồi không hợp lệ.');
    const digits = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const db = supabaseAdmin();
    const { data: existing } = await db.from(T.members).select('id').eq('room_id', room.id).eq('seat_id', seat.id).maybeSingle();
    const row = { rejoin_code_hash: await hashCode(room.id, digits), rejoin_expires_at: expires };
    const r = existing
      ? await db.from(T.members).update(row).eq('id', existing.id)
      : await db.from(T.members).insert({ room_id: room.id, uid: null, kind: 'player', seat_id: seat.id, ...row });
    if (r.error) throw new HttpError(500, 'Không tạo được mã.');
    return json({ rejoinCode: digits, expiresAt: expires });
  });
}
