import 'server-only';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import type { LiveItem } from '@/platform/live';
import { T } from './tables';

/** A "live" tournament nobody has scored for this long was most likely left open: leave it out. */
const STALE_MS = 12 * 60 * 60 * 1000;

/** Tournaments being played now, for the hub: each opens its live screen. */
export async function liveTournaments(now = Date.now()): Promise<LiveItem[]> {
  const { data, error } = await supabaseAdmin()
    .from(T.tournaments)
    .select('slug, title, updated_at')
    .eq('status', 'live')
    .gte('updated_at', new Date(now - STALE_MS).toISOString())
    .order('updated_at', { ascending: false })
    .limit(6);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { slug: string; title: string; updated_at: string }[]).map((t) => ({
    key: `badminton-tour:${t.slug}`,
    kind: 'badminton-tour' as const,
    title: t.title,
    detail: 'Giải cầu lông · đang thi đấu',
    href: `/badminton-tour/t/${t.slug}/screen`,
    cta: 'Xem trực tiếp',
    at: t.updated_at,
  }));
}
