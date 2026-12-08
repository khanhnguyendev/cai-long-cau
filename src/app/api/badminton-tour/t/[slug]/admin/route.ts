import { randomBytes } from 'node:crypto';
import { handle, json, readBody } from '@/platform/server/http';
import { HttpError } from '@/platform/server/auth';
import { linkActivity, linkedActivity, listLinkableActivities, writeActivityResult } from '@/platform/server/activityLinks';
import { deleteTournament, loadRow, loadTournament, podiumLine, updateRow } from '@/apps/badminton-tour/server/store';
import { hashPin, requireAdminCaller, validPin } from '@/apps/badminton-tour/server/access';
import { APP_ID } from '@/apps/badminton-tour/server/tables';

/** Admin-only details: the audit log, PIN status and the hub event link. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    await requireAdminCaller();
    const { slug } = await params;
    const t = await loadTournament(slug);
    const [link, linkable] = await Promise.all([linkedActivity(APP_ID, t.row.id), listLinkableActivities(APP_ID, t.row.id, 'badminton')]);
    return json({
      hasPin: !!t.row.referee_pin_hash,
      link,
      linkable,
      log: t.events
        .slice()
        .reverse()
        .slice(0, 500)
        .map((e) => ({ seq: e.seq, type: e.type, actor: e.actor, at: e.created_at, event: e.type === 'config_set' ? { type: e.type, regenerate: (e.payload as { regenerate?: boolean }).regenerate ?? false } : e.payload })),
      eventCount: t.events.length,
    });
  });
}

type Action = { action: 'set_pin'; pin: string | null } | { action: 'link'; activityId: string | null } | { action: 'delete'; confirm: string };

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    await requireAdminCaller();
    const { slug } = await params;
    const row = await loadRow(slug);
    const body = await readBody<Action>(req);
    switch (body.action) {
      case 'set_pin': {
        if (body.pin !== null && !validPin(body.pin)) throw new HttpError(400, 'PIN gồm 4–8 chữ số.');
        // a new PIN (or none) also signs every referee device out
        await updateRow(row.id, { referee_pin_hash: body.pin ? hashPin(body.pin) : null, referee_secret: randomBytes(32).toString('hex') });
        return json({ ok: true });
      }
      case 'link': {
        try {
          await linkActivity(body.activityId, APP_ID, row.id);
        } catch (e) {
          throw new HttpError(409, e instanceof Error ? e.message : 'Không liên kết được.');
        }
        if (body.activityId && row.status === 'finished') {
          const t = await loadTournament(slug);
          await writeActivityResult(APP_ID, row.id, podiumLine(t.state));
        }
        return json({ ok: true });
      }
      case 'delete': {
        if (body.confirm !== row.slug) throw new HttpError(400, 'Gõ đúng đường dẫn của giải để xoá.');
        await linkActivity(null, APP_ID, row.id);
        await deleteTournament(row.id);
        return json({ ok: true });
      }
      default:
        throw new HttpError(400, 'Dữ liệu không hợp lệ.');
    }
  });
}
