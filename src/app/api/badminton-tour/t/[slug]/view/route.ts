import { handle } from '@/platform/server/http';
import { loadTournament, publicView } from '@/apps/badminton-tour/server/store';
import { CACHE_SHORT, CACHE_VERSIONED, NO_STORE, jsonWith } from '@/apps/badminton-tour/server/http';

/**
 * Public view of a tournament. `?v=N` (the version from a Realtime ping) is cached by the CDN,
 * so a room full of screens costs one render per version.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const want = Number(new URL(req.url).searchParams.get('v'));
    const t = await loadTournament(slug);
    const view = publicView(t);
    const cache = Number.isInteger(want) && want > 0 ? (view.v >= want ? CACHE_VERSIONED : NO_STORE) : CACHE_SHORT;
    return jsonWith(view, 200, cache);
  });
}
