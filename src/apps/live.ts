import 'server-only';
import type { LiveItem } from '@/platform/live';
import { liveRooms } from './werewolf/server/live';
import { liveTournaments } from './badminton-tour/server/live';

/**
 * What every app has going on right now, for the hub's "Đang diễn ra" block. Add a source when an
 * app has something live to show. A failing source is left out rather than breaking the home page.
 */
const SOURCES: { app: string; load: () => Promise<LiveItem[]> }[] = [
  { app: 'badminton-tour', load: liveTournaments },
  { app: 'werewolf', load: liveRooms },
];

export async function liveFromApps(): Promise<LiveItem[]> {
  const all = await Promise.all(
    SOURCES.map((s) =>
      s.load().catch((e) => {
        console.error(`live: ${s.app}`, e);
        return [] as LiveItem[];
      }),
    ),
  );
  return all.flat();
}
