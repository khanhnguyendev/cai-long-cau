import { handle, json, readBody } from '@/platform/server/http';
import { eventSchema } from '@/apps/badminton-tour/engine';
import { appendEvent, loadRow } from '@/apps/badminton-tour/server/store';
import { requireEventCaller } from '@/apps/badminton-tour/server/access';

/** Append one event (a point, an undo, a result …). Admins, or the match's own referee; the engine validates. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    const body = await readBody<{ event?: unknown }>(req, 200_000);
    const parsed = eventSchema.safeParse(body.event);
    if (!parsed.success) return json({ ok: false, error: 'bad_event' }, 400);
    const ev = parsed.data;
    const caller = await requireEventCaller(req, row, 'matchId' in ev ? ev.matchId : null);
    const r = await appendEvent(slug, ev, caller.actor, caller.role);
    return json(r, r.ok ? 200 : r.error === 'conflict' ? 409 : 422);
  });
}
