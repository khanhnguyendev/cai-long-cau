import { T } from '@/apps/werewolf/server/tables';
import { apply } from '@/apps/werewolf/engine/game';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { KICKED, cryptoRng, loadRoom, membersOf, mutateWith } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

/** Join as a player (lobby only) or register this device as the shared screen. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const body = await readBody<{ as?: string; name?: string }>(req);
    const room = await loadRoom(code);
    const db = supabaseAdmin();
    const mine = await membersOf(room.id, uid);

    if (body.as === 'screen') {
      if (!mine.some((m) => m.kind === 'screen')) {
        const r = await db.from(T.members).insert({ room_id: room.id, uid, kind: 'screen' });
        if (r.error) throw new HttpError(500, 'Không đăng ký được màn hình.');
      }
      return json({ ok: true });
    }

    // Reconnect: this device already has a seat.
    const existing = mine.find((m) => m.kind === 'player');
    if (existing && existing.seat_id === null) throw new HttpError(403, KICKED);
    if (existing) return json({ ok: true, seat: existing.seat_id });

    const name = String(body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'Hãy nhập tên.');
    if (room.state.phase !== 'lobby') throw new HttpError(409, 'Ván đã bắt đầu. Hãy xin quản trò mã vào lại.');
    if (room.state.locked) throw new HttpError(403, 'Quản trò đã khóa phòng, không nhận thêm người.');

    let seatId = -1;
    const res = await mutateWith(code, (st, now) => {
      const r = apply(st, { type: 'add_seat', name }, { kind: 'gm' }, now, cryptoRng());
      if (!r.error) seatId = r.state.seats[r.state.seats.length - 1].id;
      return r;
    });
    if (res.error) throw new HttpError(400, res.error);
    const ins = await db.from(T.members).insert({ room_id: room.id, uid, kind: 'player', seat_id: seatId });
    if (ins.error) {
      // roll back the seat if the device row could not be written
      await mutateWith(code, (st, now) => apply(st, { type: 'remove_seat', seat: seatId }, { kind: 'gm' }, now, cryptoRng()));
      throw new HttpError(409, 'Thiết bị này đã có chỗ trong phòng.');
    }
    return json({ ok: true, seat: seatId });
  });
}
