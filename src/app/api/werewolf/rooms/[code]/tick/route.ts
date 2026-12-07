import { requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { loadRoom, mutate, resolveCaller } from '@/apps/werewolf/server/store';

/** Time-based progression (timers, auto-night steps). Idempotent; any room member may call it. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const body = await readBody<{ as?: string; seat?: number }>(req);
    const room = await loadRoom(code);
    await resolveCaller(room, uid, body.as ?? null, typeof body.seat === 'number' ? body.seat : null);
    const res = await mutate(code, { type: 'tick' }, { kind: 'system' }, { touch: false });
    return json({ changed: res.changed, version: res.room.version });
  });
}
