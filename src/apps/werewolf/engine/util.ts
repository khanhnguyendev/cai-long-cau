import { VILLAGE_POWER_ROLES } from './roles';
import type { GameState, RoleId, Seat, Visibility } from './types';

export class RuleError extends Error {}

export function fail(msg: string): never {
  throw new RuleError(msg);
}

export function seat(s: GameState, id: number): Seat {
  const x = s.seats.find((p) => p.id === id);
  if (!x) fail('Không tìm thấy người chơi.');
  return x;
}

export function maybeSeat(s: GameState, id: number | null | undefined): Seat | undefined {
  if (id === null || id === undefined) return undefined;
  return s.seats.find((p) => p.id === id);
}

export function alive(s: GameState): Seat[] {
  return s.seats.filter((p) => p.alive);
}

export function phaseLabel(s: GameState): string {
  if (s.phase === 'lobby') return 'L';
  if (s.phase === 'night') return `N${s.nightNum}`;
  if (s.phase === 'day') return `D${s.dayNum}`;
  return 'E';
}

export function log(s: GameState, vis: Visibility, text: string, now: number) {
  s.log.push({ t: now, at: phaseLabel(s), vis, text });
}

export function note(s: GameState, seatId: number, text: string) {
  s.privateNotes.push({ seat: seatId, text, at: phaseLabel(s) });
}

/** True if the seat currently holds a usable power of `role`. */
export function hasPower(s: GameState, p: Seat, role: RoleId): boolean {
  if (p.role !== role) return false;
  if (s.villagePowersLost && VILLAGE_POWER_ROLES.includes(role)) return false;
  return true;
}

export function holders(s: GameState, role: RoleId, onlyAlive = true): Seat[] {
  return s.seats.filter((p) => p.role === role && (!onlyAlive || p.alive));
}

export function name(s: GameState, id: number | null | undefined): string {
  return maybeSeat(s, id)?.name ?? '—';
}

/** Alive neighbours in seating order (left = previous, right = next), skipping the dead. */
export function aliveNeighbours(s: GameState, id: number): { left?: Seat; right?: Seat } {
  const order = s.seats;
  const i = order.findIndex((p) => p.id === id);
  const n = order.length;
  let left: Seat | undefined;
  let right: Seat | undefined;
  for (let k = 1; k < n; k++) {
    const p = order[(i - k + n) % n];
    if (p.alive && p.id !== id) {
      left = p;
      break;
    }
  }
  for (let k = 1; k < n; k++) {
    const p = order[(i + k) % n];
    if (p.alive && p.id !== id) {
      right = p;
      break;
    }
  }
  return { left, right };
}

/** Seats after `id` in seating order (the "left" direction for the Knight). */
export function seatsAfter(s: GameState, id: number): Seat[] {
  const i = s.seats.findIndex((p) => p.id === id);
  const out: Seat[] = [];
  for (let k = 1; k < s.seats.length; k++) out.push(s.seats[(i + k) % s.seats.length]);
  return out;
}

export function clone<T>(x: T): T {
  return structuredClone(x);
}

export function uid(rng: () => number): string {
  return Math.floor(rng() * 1e9).toString(36);
}
