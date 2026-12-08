'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ensureSession, supabaseBrowser } from '@/platform/client/supabaseBrowser';
import type { TourEvent, TournamentState } from '../engine';
import { topics } from '../topics';
import { api, bt } from './api';

export interface View {
  id: string;
  slug: string;
  v: number;
  state: TournamentState;
}

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * Live tournament view for every screen. Realtime pings ({v}) on the tournament's private
 * channel trigger a fetch of the CDN-cached view for that version. When the socket is down
 * (weak venue Wi-Fi, no anonymous session) the hook polls the tiny /version endpoint every 3 s.
 */
export function useTournament(slug: string, initial: View | null = null) {
  const [view, setView] = useState<View | null>(initial);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [connected, setConnected] = useState(false);
  const [stale, setStale] = useState(false);
  const vRef = useRef(initial?.v ?? 0);
  const inflight = useRef(false);

  const accept = useCallback((next: View) => {
    if (next.v >= vRef.current) {
      vRef.current = next.v;
      setView(next);
    }
  }, []);

  const fetchView = useCallback(
    async (v?: number) => {
      if (inflight.current) return;
      inflight.current = true;
      try {
        const next = await bt<View>(api.view(slug, v), { cache: v ? 'default' : 'no-store' });
        accept(next);
        setError(null);
        setStale(false);
      } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        if (status === 404) setError({ status, message: 'not_found' });
        setStale(true);
      } finally {
        inflight.current = false;
      }
    },
    [slug, accept],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    if (!initial) void fetchView();
  }, [fetchView, initial]);

  const id = view?.id;
  useEffect(() => {
    if (!id) return;
    let alive = true;
    let ch: RealtimeChannel | null = null;
    const sb = (() => {
      try {
        return supabaseBrowser();
      } catch {
        return null;
      }
    })();
    (async () => {
      if (!sb) return;
      try {
        await ensureSession();
        await sb.realtime.setAuth();
      } catch {
        return; // stay on polling
      }
      if (!alive) return;
      ch = sb.channel(topics.tournament(id), { config: { private: true } });
      ch.on('broadcast', { event: 'v' }, (p: { payload?: { v?: number } }) => {
        const v = p.payload?.v;
        if (typeof v === 'number' && v > vRef.current) void fetchView(v);
      }).subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setConnected(true);
          void fetchView();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConnected(false);
      });
    })();
    return () => {
      alive = false;
      setConnected(false);
      if (ch && sb) void sb.removeChannel(ch);
    };
  }, [id, fetchView]);

  // Fallback: poll the version while Realtime is not connected; refetch on focus / network back.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await bt<{ v: number }>(api.version(slug), { cache: 'no-store' });
        setStale(false);
        if (r.v > vRef.current) await fetchView(r.v);
      } catch {
        setStale(true);
      }
    };
    const timer = connected ? null : setInterval(check, 3000);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      if (timer) clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [slug, connected, fetchView]);

  /** Append an event (referee/admin). The response carries the new view, so this screen updates at once. */
  const send = useCallback(
    async (event: TourEvent): Promise<SendResult> => {
      try {
        const r = await bt<{ ok: boolean; error?: string; view?: View }>(api.events(slug), { method: 'POST', body: { event } });
        if (r.ok && r.view) accept(r.view);
        return r.ok ? { ok: true } : { ok: false, error: r.error ?? 'network' };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'network' };
      }
    },
    [slug, accept],
  );

  return { view, state: view?.state ?? null, error, connected, stale, send, refresh: fetchView };
}
