import { handle, json } from '@/platform/server/http';
import { loadRow } from '@/apps/badminton-tour/server/store';
import { identify } from '@/apps/badminton-tour/server/access';

/** What this device may do on this tournament (never cached): admin, or the matches it referees. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    const { caller, email } = await identify(req, row);
    return json({
      role: caller?.role ?? null,
      matches: caller?.role === 'referee' ? [...caller.matches.keys()] : [],
      email,
    });
  });
}
