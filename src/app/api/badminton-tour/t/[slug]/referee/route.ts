import { handle, readBody } from '@/platform/server/http';
import { HttpError } from '@/platform/server/auth';
import { loadRow } from '@/apps/badminton-tour/server/store';
import { checkPin, clearRefereeCookie, limitPinAttempts, refereeCookie, validPin } from '@/apps/badminton-tour/server/access';
import { NO_STORE, jsonWith } from '@/apps/badminton-tour/server/http';

/** Enter the referee PIN: this device gets a signed HttpOnly cookie for 12 hours. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    limitPinAttempts(req, row.id);
    const { pin } = await readBody<{ pin?: unknown }>(req);
    if (!row.referee_pin_hash) throw new HttpError(403, 'Giải này chưa bật mã PIN trọng tài.');
    if (!validPin(pin) || !checkPin(pin, row.referee_pin_hash)) throw new HttpError(403, 'Mã PIN không đúng.');
    return jsonWith({ ok: true }, 200, { ...NO_STORE, 'Set-Cookie': refereeCookie(req, row) });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    return jsonWith({ ok: true }, 200, { ...NO_STORE, 'Set-Cookie': clearRefereeCookie(row) });
  });
}
