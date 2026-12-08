import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, intParam, json } from '@/platform/server/http';
import { loadRoom, resolveCaller } from '@/apps/werewolf/server/store';
import { viewFor } from '@/apps/werewolf/server/views';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await params;
    const uid = await requireUid(req);
    const url = new URL(req.url);
    const as = url.searchParams.get('as');
    const room = await loadRoom(code);
    try {
      const caller = await resolveCaller(room, uid, as, intParam(url.searchParams.get('seat')));
      return json(viewFor(room, caller));
    } catch (e) {
      // A phone that has not joined yet is a normal state (the page shows the join form),
      // not an error: answer 200 so browsers do not log a red 403 for every new player.
      if (e instanceof HttpError && e.status === 403 && as !== 'gm' && as !== 'screen') {
        return json({ as: 'guest', message: e.message });
      }
      throw e;
    }
  });
}
