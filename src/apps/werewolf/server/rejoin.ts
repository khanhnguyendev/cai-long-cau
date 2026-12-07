import 'server-only';

export async function hashCode(roomId: string, digits: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${roomId}:${digits}`));
  return Buffer.from(buf).toString('hex');
}
