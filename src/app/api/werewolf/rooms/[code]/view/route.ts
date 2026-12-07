import { requireUid } from '@/platform/server/auth';
import { handle, intParam, json } from '@/platform/server/http';
import { loadRoom, resolveCaller } from '@/apps/werewolf/server/store';
import { viewFor } from '@/apps/werewolf/server/views';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const url = new URL(req.url);
    const room = await loadRoom(code);
    const caller = await resolveCaller(room, uid, url.searchParams.get('as'), intParam(url.searchParams.get('seat')));
    return json(viewFor(room, caller));
  });
}
