import 'server-only';

/** JSON response with extra headers (cache policy, Set-Cookie). */
export function jsonWith(data: unknown, status: number, headers: Record<string, string>) {
  return Response.json(data, { status, headers: { 'x-server-time': String(Date.now()), ...headers } });
}

/** Public reads: the CDN absorbs a crowd of screens; each version URL never changes. */
export const CACHE_SHORT = { 'Cache-Control': 'public, max-age=0, s-maxage=1, stale-while-revalidate=2' };
export const CACHE_VERSIONED = { 'Cache-Control': 'public, max-age=0, s-maxage=86400' };
export const NO_STORE = { 'Cache-Control': 'no-store' };
