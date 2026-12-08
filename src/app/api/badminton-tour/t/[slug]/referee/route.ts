import { handle, readBody } from '@/platform/server/http';
import { HttpError } from '@/platform/server/auth';
import { loadRow } from '@/apps/badminton-tour/server/store';
import { clearRefereeCookie, deviceOf, limitClaims, newDevice, refereeCookie } from '@/apps/badminton-tour/server/access';
import { claimQr, cleanName, validToken } from '@/apps/badminton-tour/server/referees';
import { NO_STORE, jsonWith } from '@/apps/badminton-tour/server/http';

/**
 * Scan a match's QR: the first device to send its token with a name becomes the match's referee.
 * The token is single-use; this device keeps one id (cookie) across the matches it referees.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    limitClaims(req, row.id);
    const { matchId, token, name } = await readBody<{ matchId?: unknown; token?: unknown; name?: unknown }>(req);
    const who = cleanName(name);
    if (!who) throw new HttpError(400, 'name_required');
    if (typeof matchId !== 'string' || !validToken(token)) throw new HttpError(400, 'qr_used');
    const device = deviceOf(req, row) ?? newDevice();
    if (!(await claimQr(row.id, matchId, token, device, who))) throw new HttpError(410, 'qr_used');
    return jsonWith({ ok: true }, 200, { ...NO_STORE, 'Set-Cookie': refereeCookie(req, row, device) });
  });
}

/** Leave: this device forgets its referee id (the admin issues a new QR to hand the match on). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    return jsonWith({ ok: true }, 200, { ...NO_STORE, 'Set-Cookie': clearRefereeCookie(row) });
  });
}
