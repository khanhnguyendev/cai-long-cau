'use client';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Short alert sounds made with Web Audio (no audio files), for phones that cannot vibrate (iPhone).
 *
 * Browsers, iOS Safari above all, only let a page make sound after a user gesture. Call
 * useAudioUnlock() in an app: the first tap anywhere unlocks audio for the rest of the visit.
 * Until then chime() is a no-op and useAudioReady() is false, so the UI can ask for a tap.
 */

type Kind = 'turn' | 'next';

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const PREF = 'clc-sound';

/** The visitor's choice, kept on the device; on unless they turned it off. */
export function soundEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(PREF) !== '0';
}

export function setSoundEnabled(on: boolean) {
  localStorage.setItem(PREF, on ? '1' : '0');
  emit();
}

interface AudioSessionNav {
  audioSession?: { type: string };
}

/** Safari 16.4+: "playback" is heard even with the ring/silent switch on. Used only while a chime plays. */
function setSession(type: 'playback' | 'auto') {
  const s = (navigator as unknown as AudioSessionNav).audioSession;
  if (s) {
    try {
      s.type = type;
    } catch {
      // older Safari: the property exists but is read-only
    }
  }
}

/** Create or resume the audio context. Must run inside a user gesture to succeed on iOS. */
export function unlockAudio() {
  if (typeof window === 'undefined') return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      ctx.onstatechange = emit;
    }
    if (ctx.state !== 'running') void ctx.resume().then(emit, () => {});
    // Older iOS also wants a sound started inside the gesture: one silent sample.
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // no Web Audio: stay silent
  }
}

const isReady = () => !!ctx && ctx.state === 'running';

/**
 * Play an alert. "turn": a bright two-note bell, repeated once (your turn now).
 * "next": one soft note (you are next). Returns false when it could not play.
 */
export function chime(kind: Kind): boolean {
  if (!soundEnabled() || !ctx || ctx.state !== 'running') return false;
  setSession('playback');
  const t0 = ctx.currentTime + 0.02;
  const notes: [freq: number, at: number, len: number, vol: number][] =
    kind === 'turn'
      ? [
          [880, 0, 0.35, 0.5],
          [1318.5, 0.16, 0.6, 0.45],
          [880, 0.9, 0.35, 0.5],
          [1318.5, 1.06, 0.7, 0.45],
        ]
      : [[659.3, 0, 0.5, 0.3]];
  let end = 0;
  for (const [freq, at, len, vol] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    // quick attack, bell-like decay
    gain.gain.setValueAtTime(0.0001, t0 + at);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + len + 0.05);
    end = Math.max(end, at + len);
  }
  setTimeout(() => setSession('auto'), (end + 0.2) * 1000);
  return true;
}

/** Unlock audio on the first tap, click or key press of the visit (and again if iOS suspends it). */
export function useAudioUnlock() {
  useEffect(() => {
    const on = () => unlockAudio();
    const opts = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', on, opts);
    window.addEventListener('touchend', on, opts);
    window.addEventListener('keydown', on, opts);
    return () => {
      window.removeEventListener('pointerdown', on, opts);
      window.removeEventListener('touchend', on, opts);
      window.removeEventListener('keydown', on, opts);
    };
  }, []);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Whether a chime would be heard right now (unlocked), and whether the visitor wants sound. */
export function useAudioReady(): { ready: boolean; enabled: boolean } {
  const ready = useSyncExternalStore(subscribe, isReady, () => false);
  const enabled = useSyncExternalStore(subscribe, soundEnabled, () => true);
  return { ready, enabled };
}
