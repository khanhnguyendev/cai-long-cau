'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Action } from '@/apps/werewolf/engine/game';
import type { GMView, PlayerView, PublicView } from '@/apps/werewolf/engine/projections';
import { api, ApiError, serverNow } from '@/platform/client/api';
import { ensureSession, supabaseBrowser } from '@/platform/client/supabaseBrowser';
import { topics } from '../topics';

export type As = 'gm' | 'screen' | 'player';

interface ViewBase {
  roomId: string;
  code: string;
  version: number;
  isDemo: boolean;
}
export type RoomView =
  | (ViewBase & { as: 'gm'; gm: GMView })
  | (ViewBase & { as: 'screen'; pub: PublicView })
  | (ViewBase & { as: 'player'; seat: number; demo: boolean; player: PlayerView });

export interface ActResult {
  ok: boolean;
  error?: string;
  warnings?: string[];
}

/**
 * Subscribe to a room. Realtime only sends `{v}` pings on private channels; on each
 * ping (and on reconnect / tab focus) we refetch our own projection from the server.
 */
export function useRoom(code: string, as: As, seat: number | null, enabled = true) {
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState(true);
  const [chatPing, setChatPing] = useState(0);
  const versionRef = useRef(-1);
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const qs = `as=${as}${seat !== null ? `&seat=${seat}` : ''}`;

  const refresh = useCallback(async () => {
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    inflight.current = (async () => {
      try {
        const v = await api<RoomView | { as: 'guest'; message: string }>(`/api/werewolf/rooms/${code}/view?${qs}`);
        if (v.as === 'guest') {
          // this device has no seat yet: same as the former 403, the page shows the join form
          setError({ status: 403, message: v.message });
          return;
        }
        if (v.version >= versionRef.current || v.as !== view?.as) {
          versionRef.current = v.version;
          setView(v);
        }
        setError(null);
      } catch (e) {
        if (e instanceof ApiError) setError({ status: e.status, message: e.message });
        else setError({ status: 0, message: 'Mất kết nối.' });
      } finally {
        inflight.current = null;
        if (again.current) {
          again.current = false;
          void refresh();
        }
      }
    })();
    return inflight.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, qs]);

  // initial load
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        await ensureSession();
        if (!cancelled) await refresh();
      } catch (e) {
        setError({ status: 0, message: e instanceof Error ? e.message : 'Lỗi' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, refresh]);

  // realtime subscriptions (needs roomId from the first view)
  const roomId = view?.roomId;
  const playerSeat = view?.as === 'player' ? view.seat : null;
  useEffect(() => {
    if (!enabled || !roomId) return;
    const sb = supabaseBrowser();
    const chans: RealtimeChannel[] = [];
    let alive = true;
    (async () => {
      await sb.realtime.setAuth();
      if (!alive) return;
      const onPing = (p: { payload?: { v?: number } }) => {
        const v = p.payload?.v;
        if (typeof v !== 'number' || v > versionRef.current) void refresh();
      };
      const presenceKey = as === 'player' ? `p:${playerSeat}` : as;
      const room = sb.channel(topics.room(roomId), { config: { private: true, presence: { key: presenceKey } } });
      room
        .on('broadcast', { event: 'v' }, onPing)
        .on('presence', { event: 'sync' }, () => {
          const st = room.presenceState();
          setOnline(new Set(Object.keys(st)));
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            setConnected(true);
            await room.track({ at: Date.now() });
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConnected(false);
          }
        });
      chans.push(room);
      const privateTopic = as === 'gm' ? topics.gm(roomId) : as === 'player' && playerSeat !== null ? topics.seat(roomId, playerSeat) : null;
      if (privateTopic) {
        const ch = sb.channel(privateTopic, { config: { private: true } });
        ch.on('broadcast', { event: 'v' }, onPing)
          .on('broadcast', { event: 'chat' }, () => setChatPing((n) => n + 1))
          .subscribe();
        chans.push(ch);
      }
    })();
    return () => {
      alive = false;
      chans.forEach((c) => void sb.removeChannel(c));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, roomId, as, playerSeat]);

  // refetch when the tab becomes visible / network returns; slow poll as a safety net
  useEffect(() => {
    if (!enabled) return;
    const onVis = () => document.visibilityState === 'visible' && void refresh();
    window.addEventListener('focus', onVis);
    window.addEventListener('online', onVis);
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(() => document.visibilityState === 'visible' && void refresh(), 15_000);
    return () => {
      window.removeEventListener('focus', onVis);
      window.removeEventListener('online', onVis);
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(t);
    };
  }, [enabled, refresh]);

  const act = useCallback(
    async (action: Action | { type: 'demo_bots' }, opts: { seatOverride?: number } = {}): Promise<ActResult> => {
      try {
        const r = await api<ActResult & { view?: RoomView }>(`/api/werewolf/rooms/${code}/action`, {
          method: 'POST',
          body: { as, seat: opts.seatOverride ?? seat ?? undefined, action },
        });
        if (r.view && r.view.version >= versionRef.current) {
          versionRef.current = r.view.version;
          setView(r.view);
        }
        return { ok: r.ok, error: r.error, warnings: r.warnings };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'Lỗi' };
      }
    },
    [code, as, seat],
  );

  return { view, error, online, connected, refresh, act, chatPing };
}

/** GM and TV drive time-based progression by calling /tick when a deadline passes. */
export function useTicker(code: string, as: As, deadline: number | null, pollNight: boolean, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const call = () => api(`/api/werewolf/rooms/${code}/tick`, { method: 'POST', body: { as } }).catch(() => {});
    let t: ReturnType<typeof setTimeout> | undefined;
    if (deadline !== null) {
      const ms = Math.max(0, deadline - serverNow()) + 300 + Math.random() * 400;
      t = setTimeout(() => !stopped && void call(), ms);
    }
    const poll = pollNight ? setInterval(() => !stopped && void call(), 2000 + Math.random() * 500) : undefined;
    return () => {
      stopped = true;
      if (t) clearTimeout(t);
      if (poll) clearInterval(poll);
    };
  }, [code, as, deadline, pollNight, enabled]);
}
