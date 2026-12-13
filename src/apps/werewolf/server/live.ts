import 'server-only';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import type { LiveItem } from '@/platform/live';
import { T } from './tables';

/** A room counts as live while a game is set up or running and someone touched it recently. */
const ACTIVE_MS = 2 * 60 * 60 * 1000;

interface Row {
  code: string;
  last_activity_at: string;
  phase: string | null;
  night: number | null;
  day: number | null;
  seats: unknown[] | null;
  locked: boolean | null;
}

/**
 * Open Ma Sói rooms for the hub. Public on purpose: the GM can remove a stranger who joins.
 * Only the code, phase and player count leave the server, never the state (roles are in it).
 * Demo rooms (bots only) and rooms the GM locked are left out.
 */
export async function liveRooms(now = Date.now()): Promise<LiveItem[]> {
  const since = new Date(now - ACTIVE_MS).toISOString();
  const { data, error } = await supabaseAdmin()
    .from(T.rooms)
    .select('code, last_activity_at, phase:state->>phase, night:state->nightNum, day:state->dayNum, seats:state->seats, locked:state->locked')
    .eq('is_demo', false)
    .gte('last_activity_at', since)
    .order('last_activity_at', { ascending: false })
    .limit(6);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[])
    // a room the GM locked is private: nobody new can join, so it is not advertised either
    .filter((r) => r.phase && r.phase !== 'end' && r.locked !== true)
    .map((r) => {
      const players = Array.isArray(r.seats) ? r.seats.length : 0;
      const lobby = r.phase === 'lobby';
      const stage = lobby ? 'Phòng chờ' : r.phase === 'night' ? `Đêm ${r.night ?? 1}` : `Ngày ${r.day ?? 1}`;
      return {
        key: `werewolf:${r.code}`,
        kind: 'werewolf' as const,
        title: `Ma Sói · phòng ${r.code}`,
        detail: `${stage} · ${players} người chơi`,
        // In the lobby a visitor can take a seat; once dealt they can still watch the shared screen.
        href: lobby ? `/werewolf/j/${r.code}` : `/werewolf/r/${r.code}/screen`,
        cta: lobby ? 'Vào phòng' : 'Xem',
        at: r.last_activity_at,
      };
    });
}
