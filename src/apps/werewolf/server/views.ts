import 'server-only';
import { projectGM, projectPlayer, projectPublic } from '@/apps/werewolf/engine/projections';
import type { Caller, RoomRow } from './store';

/** Build the projection for a caller. This is the only game data a device ever receives. */
export function viewFor(room: RoomRow, c: Caller) {
  const now = Date.now();
  const base = { roomId: room.id, code: room.code, version: room.version, isDemo: room.is_demo };
  if (c.kind === 'gm') return { ...base, as: 'gm' as const, gm: projectGM(room.state, now) };
  if (c.kind === 'screen') return { ...base, as: 'screen' as const, pub: projectPublic(room.state, 'screen', now) };
  return { ...base, as: 'player' as const, seat: c.seat, demo: c.demo, player: projectPlayer(room.state, c.seat, now) };
}
