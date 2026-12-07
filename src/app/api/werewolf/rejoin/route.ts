import { T } from '@/apps/werewolf/server/tables';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { hashCode } from '@/apps/werewolf/server/rejoin';
import { loadRoom } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

/** Bind a seat to this device using the GM's one-time rejoin code. The old device loses access. */
export async function POST(req: Request) {
  return handle(async () => {
    const uid = await requireUid(req);
    const b = await readBody<{ code?: string; rejoinCode?: string }>(req);
    const room = await loadRoom(String(b.code ?? ''));
    const digits = String(b.rejoinCode ?? '').replace(/\D/g, '');
    if (digits.length !== 6) throw new HttpError(400, 'Mã gồm 6 chữ số.');
    const db = supabaseAdmin();
    const h = await hashCode(room.id, digits);
    const { data: m } = await db
      .from(T.members)
      .select('id, seat_id, rejoin_expires_at')
      .eq('room_id', room.id)
      .eq('rejoin_code_hash', h)
      .maybeSingle();
    if (!m || !m.rejoin_expires_at || new Date(m.rejoin_expires_at).getTime() < Date.now())
      throw new HttpError(400, 'Mã không đúng hoặc đã hết hạn.');
    // this device may not hold another seat in the room
    await db.from(T.members).delete().eq('room_id', room.id).eq('uid', uid).eq('kind', 'player');
    const r = await db.from(T.members).update({ uid, rejoin_code_hash: null, rejoin_expires_at: null }).eq('id', m.id);
    if (r.error) throw new HttpError(500, 'Không vào lại được.');
    return json({ ok: true, seat: m.seat_id, code: room.code });
  });
}
