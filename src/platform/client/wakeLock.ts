'use client';
import { useEffect } from 'react';

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}
interface WakeLockNav {
  wakeLock?: { request(type: 'screen'): Promise<Sentinel> };
}

/**
 * Keep the screen on while `active` (Screen Wake Lock API: iOS Safari 16.4+, Chrome, Android).
 * A page only gets sound and realtime pings while it is on screen, so a phone that dims and
 * locks in the middle of a game misses its turn. The browser drops the lock whenever the tab
 * is hidden; we take it again when the tab comes back. Unsupported browsers: no-op.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const wl = (navigator as unknown as WakeLockNav).wakeLock;
    if (!wl) return;
    let lock: Sentinel | null = null;
    let alive = true;
    const take = async () => {
      if (!alive || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const l = await wl.request('screen');
        if (!alive) return void l.release().catch(() => {});
        lock = l;
      } catch {
        // denied (low battery mode, not visible yet, iframe without permission): try again on the next tap
      }
    };
    void take();
    const onVis = () => void take();
    document.addEventListener('visibilitychange', onVis);
    // iOS may refuse a request that does not follow a user gesture: retry on taps until it holds
    document.addEventListener('pointerdown', onVis, { passive: true });
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('pointerdown', onVis);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
