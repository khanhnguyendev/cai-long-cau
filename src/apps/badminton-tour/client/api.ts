'use client';

export class BtError extends Error {
  constructor(public status: number, message: string, public issues?: { path: string; message: string }[]) {
    super(message);
  }
}

/** Same-origin JSON fetch with cookies (admin Google session, referee cookie). */
export async function bt<T>(path: string, init: { method?: string; body?: unknown; cache?: RequestCache } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: init.cache ?? 'no-store',
    });
  } catch {
    throw new BtError(0, 'network');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; issues?: { path: string; message: string }[] };
  if (!res.ok && !(res.status === 422 || res.status === 409)) throw new BtError(res.status, data.error ?? 'network', data.issues);
  return data as T;
}

export const api = {
  view: (slug: string, v?: number) => `/api/badminton-tour/t/${slug}/view${v ? `?v=${v}` : ''}`,
  version: (slug: string) => `/api/badminton-tour/t/${slug}/version`,
  events: (slug: string) => `/api/badminton-tour/t/${slug}/events`,
  me: (slug: string) => `/api/badminton-tour/t/${slug}/me`,
  referee: (slug: string) => `/api/badminton-tour/t/${slug}/referee`,
  admin: (slug: string) => `/api/badminton-tour/t/${slug}/admin`,
  tournaments: '/api/badminton-tour/tournaments',
};
