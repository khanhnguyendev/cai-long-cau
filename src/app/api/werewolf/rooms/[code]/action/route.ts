import { T } from '@/apps/werewolf/server/tables';
import { runBots } from '@/apps/werewolf/engine/bots';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { PLAYER_ACTIONS, parseAction } from '@/apps/werewolf/server/schemas';
import { actorOf, loadRoom, mutate, mutateWith, resolveCaller } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { viewFor } from '@/apps/werewolf/server/views';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const body = await readBody<{ as?: string; seat?: number; action?: { type?: string } }>(req);
    const room = await loadRoom(code);
    const caller = await resolveCaller(room, uid, body.as ?? null, typeof body.seat === 'number' ? body.seat : null);
    if (caller.kind === 'screen') throw new HttpError(403, 'Màn hình chung chỉ để xem.');

    if (body.action?.type === 'demo_bots') {
      if (caller.kind !== 'gm' || !room.is_demo) throw new HttpError(403, 'Chỉ dùng trong phòng thử.');
      const res = await mutateWith(code, (st, now, rng) => ({ state: runBots(st, now, rng) }));
      return json({ ok: true, view: viewFor(res.room, caller) });
    }

    let action;
    try {
      action = parseAction(body.action);
    } catch {
      throw new HttpError(400, 'Hành động không hợp lệ.');
    }
    if (caller.kind === 'player' && !PLAYER_ACTIONS.has(action.type)) throw new HttpError(403, 'Chỉ quản trò mới làm được việc này.');

    const res = await mutate(code, action, actorOf(caller));
    if (!res.error && res.changed && action.type === 'remove_seat') {
      // Keep the device's row without a seat: the join route then refuses it (no rejoining as a new name).
      // A seat nobody holds yet (uid null: pending rejoin code) has nothing to block and goes away.
      const db = supabaseAdmin();
      await db.from(T.members).delete().eq('room_id', room.id).eq('seat_id', action.seat).is('uid', null);
      await db.from(T.members).update({ seat_id: null, rejoin_code_hash: null, rejoin_expires_at: null }).eq('room_id', room.id).eq('seat_id', action.seat);
    }
    return json({ ok: !res.error && !res.warnings, error: res.error, warnings: res.warnings, view: viewFor(res.room, caller) });
  });
}
