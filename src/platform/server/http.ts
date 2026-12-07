import 'server-only';
import { HttpError } from './auth';

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'x-server-time': String(Date.now()) },
  });
}

export async function readBody<T = unknown>(req: Request, max = 16_384): Promise<T> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > max) throw new HttpError(413, 'Dữ liệu quá lớn.');
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, 'Dữ liệu quá lớn.');
  try {
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    throw new HttpError(400, 'Dữ liệu không hợp lệ.');
  }
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: e instanceof Error && e.message.startsWith('Dữ liệu') ? e.message : 'Lỗi máy chủ.' }, 500);
  }
}

export function intParam(v: string | null): number | null {
  if (v === null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}
