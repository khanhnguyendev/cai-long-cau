import { T } from '@/apps/werewolf/server/tables';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, intParam, json, readBody } from '@/platform/server/http';
import { loadRoom, resolveCaller } from '@/apps/werewolf/server/store';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

async function keyFor(req: Request, code: string, as: string | null, seat: number | null) {
  const uid = await requireUid(req);
  const room = await loadRoom(code);
  const c = await resolveCaller(room, uid, as, seat);
  if (c.kind === 'screen') throw new HttpError(403, 'Màn hình chung không có ghi chú.');
  return { room, uid, key: c.kind === 'gm' ? 'gm' : String(c.seat) };
}

/** Private notes: readable only by their owner (GM or the seat's device). */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const u = new URL(req.url);
    const { room, key } = await keyFor(req, code, u.searchParams.get('as'), intParam(u.searchParams.get('seat')));
    const { data } = await supabaseAdmin().from(T.notes).select('body').eq('room_id', room.id).eq('seat_key', key).maybeSingle();
    return json({ body: data?.body ?? '' });
  });
}

export async function PUT(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const b = await readBody<{ as?: string; seat?: number; body?: string }>(req, 20_000);
    const { room, uid, key } = await keyFor(req, code, b.as ?? null, typeof b.seat === 'number' ? b.seat : null);
    const body = String(b.body ?? '').slice(0, 10_000);
    const r = await supabaseAdmin()
      .from(T.notes)
      .upsert({ room_id: room.id, seat_key: key, uid, body, updated_at: new Date().toISOString() });
    if (r.error) throw new HttpError(500, 'Không lưu được ghi chú.');
    return json({ ok: true });
  });
}
