import 'server-only';
import { changedAudiences } from '@/apps/werewolf/engine/projections';
import type { RoomRow } from './store';
import { topics } from '../topics';
import { env } from '@/platform/server/supabaseAdmin';

export { topics };

/**
 * Realtime carries only a version number — never game data. Clients refetch their own
 * projection from /view. We only ping audiences whose projection actually changed, so a
 * player acting at night does not make other phones light up.
 */
export async function broadcastChanges(prev: RoomRow, next: RoomRow) {
  const msgs: { topic: string; event: string; payload: { v: number }; private: true }[] = [];
  const v = { v: next.version };
  const changed = changedAudiences(prev.state, next.state);
  if (changed.public) msgs.push({ topic: topics.room(next.id), event: 'v', payload: v, private: true });
  for (const seat of changed.seats) msgs.push({ topic: topics.seat(next.id, seat), event: 'v', payload: v, private: true });
  msgs.push({ topic: topics.gm(next.id), event: 'v', payload: v, private: true });
  await send(msgs);
}

export async function pingTopics(list: string[], event = 'v', payload: Record<string, unknown> = {}) {
  await send(list.map((topic) => ({ topic, event, payload, private: true as const })));
}

async function send(messages: { topic: string; event: string; payload: unknown; private: true }[]) {
  if (!messages.length) return;
  const { url, service } = env();
  const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok && res.status !== 202) throw new Error(`broadcast ${res.status}: ${await res.text()}`);
}
