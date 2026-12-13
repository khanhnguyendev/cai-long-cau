'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

/** Presence keys ('gm', 'screen', 'p:<seat>'): connected devices, and those whose page is not on screen. */
export interface Presence {
  online: Set<string>;
  away: Set<string>;
}

/** Status of a seat's phone, for <OfflineDot {...phoneOf(p, seat)} />. Bots have no phone. */
export function phoneOf(p: Presence, seat: number, bot?: boolean): { offline: boolean; away: boolean } {
  if (bot) return { offline: false, away: false };
  const k = `p:${seat}`;
  return { offline: !p.online.has(k), away: p.away.has(k) };
}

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
  const [away, setAway] = useState<Set<string>>(new Set());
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
    let subscribed = false;
    let onVisTrack: (() => void) | null = null;
    let room: RealtimeChannel | null = null;
    // tell the others whether this page is on screen: the GM sees who switched app mid-game
    const track = async () => {
      if (subscribed && room) await room.track({ at: Date.now(), away: document.visibilityState !== 'visible' }).catch(() => {});
    };
    (async () => {
      await sb.realtime.setAuth();
      if (!alive) return;
      const onPing = (p: { payload?: { v?: number } }) => {
        const v = p.payload?.v;
        if (typeof v !== 'number' || v > versionRef.current) void refresh();
      };
      const presenceKey = as === 'player' ? `p:${playerSeat}` : as;
      const ch0 = sb.channel(topics.room(roomId), { config: { private: true, presence: { key: presenceKey } } });
      room = ch0;
      ch0
        .on('broadcast', { event: 'v' }, onPing)
        .on('presence', { event: 'sync' }, () => {
          const st = ch0.presenceState<{ away?: boolean }>();
          setOnline(new Set(Object.keys(st)));
          // a key is away when none of its connections has the page on screen
          setAway(new Set(Object.entries(st).filter(([, metas]) => metas.length > 0 && metas.every((m) => m.away)).map(([k]) => k)));
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            setConnected(true);
            subscribed = true;
            await track();
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConnected(false);
          }
        });
      chans.push(ch0);
      onVisTrack = () => void track();
      document.addEventListener('visibilitychange', onVisTrack);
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
      if (onVisTrack) document.removeEventListener('visibilitychange', onVisTrack);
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

  const presence = useMemo<Presence>(() => ({ online, away }), [online, away]);
  return { view, error, online, presence, connected, refresh, act, chatPing };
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
