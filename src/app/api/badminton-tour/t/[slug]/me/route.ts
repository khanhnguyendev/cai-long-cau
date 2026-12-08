import { handle, json } from '@/platform/server/http';
import { loadRow } from '@/apps/badminton-tour/server/store';
import { callerOf } from '@/apps/badminton-tour/server/access';

/** What this device may do on this tournament (never cached). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    const c = await callerOf(req, row);
    return json({ role: c?.role ?? null, refereeEnabled: !!row.referee_pin_hash });
  });
}
