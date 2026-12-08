import { handle } from '@/platform/server/http';
import { loadRow } from '@/apps/badminton-tour/server/store';
import { CACHE_SHORT, jsonWith } from '@/apps/badminton-tour/server/http';

/** Fallback when Realtime is down: screens poll this tiny, CDN-cached version number. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const row = await loadRow(slug);
    return jsonWith({ v: row.head_seq }, 200, CACHE_SHORT);
  });
}
