import { handle, json, readBody } from '@/platform/server/http';
import { HttpError } from '@/platform/server/auth';
import { linkActivity, linkedActivity, listLinkableActivities, writeActivityResult } from '@/platform/server/activityLinks';
import { deleteTournament, loadRow, loadTournament, podiumLine } from '@/apps/badminton-tour/server/store';
import { requireAdminCaller } from '@/apps/badminton-tour/server/access';
import { assignEmail, clearReferee, listReferees, newQr, validEmail } from '@/apps/badminton-tour/server/referees';
import { APP_ID } from '@/apps/badminton-tour/server/tables';

/** Admin-only details: the audit log, the referee of each match and the hub event link. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    await requireAdminCaller();
    const { slug } = await params;
    const t = await loadTournament(slug);
    const [link, linkable, refs] = await Promise.all([linkedActivity(APP_ID, t.row.id), listLinkableActivities(APP_ID, t.row.id, 'badminton'), listReferees(t.row.id)]);
    return json({
      // An unscanned QR token is shown to admins only, so they can display the code again.
      referees: refs.map((r) => ({ matchId: r.match_id, email: r.email, name: r.name, token: r.qr_token, claimed: !!r.device, at: r.updated_at })),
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

type Action =
  | { action: 'ref_email'; matchId: string; email: string }
  | { action: 'ref_qr'; matchId: string }
  | { action: 'ref_clear'; matchId: string }
  | { action: 'link'; activityId: string | null } | { action: 'delete'; confirm: string };

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const admin = await requireAdminCaller();
    const { slug } = await params;
    const row = await loadRow(slug);
    const body = await readBody<Action>(req);
    // Referee actions name a match of this tournament.
    const match = async (id: unknown) => {
      const t = await loadTournament(slug);
      if (typeof id !== 'string' || !t.state.matches[id]) throw new HttpError(400, 'unknown_match');
      return id;
    };
    switch (body.action) {
      // Each one replaces whoever referees the match now.
      case 'ref_email': {
        if (!validEmail(body.email)) throw new HttpError(400, 'bad_email');
        await assignEmail(row.id, await match(body.matchId), body.email.trim().toLowerCase(), admin.actor);
        return json({ ok: true });
      }
      case 'ref_qr':
        return json({ ok: true, token: await newQr(row.id, await match(body.matchId), admin.actor) });
      case 'ref_clear':
        await clearReferee(row.id, await match(body.matchId));
        return json({ ok: true });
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
