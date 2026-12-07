/**
 * Realtime topic names (shared by browser and server). Every CLC app prefixes its topics with
 * its app id so the per-app RLS policies on realtime.messages never overlap.
 *   werewolf:room:<room_id>            every member of the room (public pings + presence)
 *   werewolf:gm:<room_id>              the GM device
 *   werewolf:seat:<room_id>:<seat_id>  the device bound to that seat (or the GM of a demo room)
 */
export const topics = {
  room: (roomId: string) => `werewolf:room:${roomId}`,
  gm: (roomId: string) => `werewolf:gm:${roomId}`,
  seat: (roomId: string, seat: number) => `werewolf:seat:${roomId}:${seat}`,
};
