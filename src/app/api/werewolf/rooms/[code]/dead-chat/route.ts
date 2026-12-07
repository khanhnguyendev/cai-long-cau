import { T } from '@/apps/werewolf/server/tables';
import { HttpError, requireUid } from '@/platform/server/auth';
import { topics, pingTopics } from '@/apps/werewolf/server/broadcast';
import { handle, intParam, json, readBody } from '@/platform/server/http';
import { loadRoom, resolveCaller, type RoomRow, type Caller } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

function allowed(room: RoomRow, c: Caller): boolean {
  if (c.kind === 'gm') return true;
  if (c.kind !== 'player') return false;
  const s = room.state.seats.find((x) => x.id === c.seat);
  return !!s && !s.alive;
}

/** Chat between dead players (and the GM). Living players and the TV are refused. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const u = new URL(req.url);
    const room = await loadRoom(code);
    const c = await resolveCaller(room, uid, u.searchParams.get('as'), intParam(u.searchParams.get('seat')));
    if (!allowed(room, c)) throw new HttpError(403, 'Chỉ người đã chết mới xem được.');
    const { data } = await supabaseAdmin()
      .from(T.deadChat)
      .select('id, seat_id, name, body, created_at')
      .eq('room_id', room.id)
      .order('id', { ascending: true })
      .limit(200);
    return json({ messages: data ?? [] });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const b = await readBody<{ as?: string; seat?: number; body?: string }>(req);
    const room = await loadRoom(code);
    const c = await resolveCaller(room, uid, b.as ?? null, typeof b.seat === 'number' ? b.seat : null);
    if (c.kind !== 'player' || !allowed(room, c)) throw new HttpError(403, 'Chỉ người đã chết mới được nhắn.');
    const text = String(b.body ?? '').trim().slice(0, 500);
    if (!text) throw new HttpError(400, 'Tin nhắn trống.');
    const seat = room.state.seats.find((x) => x.id === c.seat)!;
    const r = await supabaseAdmin().from(T.deadChat).insert({ room_id: room.id, seat_id: seat.id, name: seat.name, body: text });
    if (r.error) throw new HttpError(500, 'Không gửi được.');
    const deadTopics = room.state.seats.filter((x) => !x.alive).map((x) => topics.seat(room.id, x.id));
    await pingTopics([...deadTopics, topics.gm(room.id)], 'chat').catch(() => {});
    return json({ ok: true });
  });
}
