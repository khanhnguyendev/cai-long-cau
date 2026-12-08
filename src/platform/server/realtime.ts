import 'server-only';
import { env } from './supabaseAdmin';

export interface BroadcastMessage {
  topic: string;
  event: string;
  payload: unknown;
  private: true;
}

/** Send Realtime broadcasts through the REST endpoint with the service role (server only). */
export async function broadcast(messages: BroadcastMessage[]): Promise<void> {
  if (!messages.length) return;
  const { url, service } = env();
  const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok && res.status !== 202) throw new Error(`broadcast ${res.status}: ${await res.text()}`);
}
