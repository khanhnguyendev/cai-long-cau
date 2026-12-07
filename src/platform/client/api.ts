'use client';
import { accessToken } from './supabaseBrowser';

let offset = 0; // serverTime - clientTime
export const serverNow = () => Date.now() + offset;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await accessToken();
  const t0 = Date.now();
  const res = await fetch(path, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  const st = Number(res.headers.get('x-server-time'));
  if (st) {
    const rtt = Date.now() - t0;
    offset = st + rtt / 2 - Date.now();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'Lỗi kết nối.');
  return data as T;
}
