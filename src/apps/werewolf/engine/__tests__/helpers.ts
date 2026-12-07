import { apply, createGame, type Action } from '../game';
import { seeded } from '../rng';
import type { Actor, GameState, RoleId, Settings } from '../types';
import { assignRole, startNight } from '../night';

export const GM: Actor = { kind: 'gm' };
export const P = (seat: number): Actor => ({ kind: 'player', seat });

export class Sim {
  s: GameState;
  now = 1_000_000;
  rng = seeded(42);
  constructor(settings: Partial<Settings> = {}, names = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Khoa', 'Lan']) {
    this.s = createGame(settings);
    for (const n of names) this.ok({ type: 'add_seat', name: n });
  }
  ok(a: Action, actor: Actor = GM) {
    const r = apply(this.s, a, actor, this.now, this.rng);
    if (r.error) throw new Error(`${a.type}: ${r.error}`);
    if (r.warnings) throw new Error(`${a.type}: warnings ${r.warnings.join(' | ')}`);
    this.s = r.state;
    return this;
  }
  /** Ack warnings (manual GM). */
  ack(a: Action & { type: 'night_submit' }) {
    return this.ok({ ...a, ack: true });
  }
  err(a: Action, actor: Actor = GM): string {
    const r = apply(this.s, a, actor, this.now, this.rng);
    if (!r.error) throw new Error(`${a.type}: expected an error`);
    return r.error;
  }
  warn(a: Action, actor: Actor = GM): string[] {
    const r = apply(this.s, a, actor, this.now, this.rng);
    if (!r.warnings) throw new Error(`${a.type}: expected warnings (got ${r.error ?? 'ok'})`);
    return r.warnings;
  }
  advance(ms: number) {
    this.now += ms;
    return this;
  }
  /** Deal, then force a specific role layout (seat order). */
  dealAs(roles: RoleId[], center: RoleId[] = []) {
    const deck: Partial<Record<RoleId, number>> = {};
    for (const r of [...roles, ...center]) deck[r] = (deck[r] ?? 0) + 1;
    this.ok({ type: 'set_deck', deck });
    this.ok({ type: 'deal' });
    // override the random deal so tests are explicit; then restart the night with the right actors
    const s = this.s;
    s.seats.forEach((p, i) => {
      p.originalRole = null;
      p.infected = false;
      assignRole(p, roles[i]);
    });
    s.centerCards = center;
    s.nightNum = 0;
    s.night = null;
    s.log = [];
    s.privateNotes = [];
    startNight(s, this.now, this.rng);
    return this;
  }
  id(name: string) {
    return this.s.seats.find((p) => p.name === name)!.id;
  }
  seat(name: string) {
    return this.s.seats.find((p) => p.name === name)!;
  }
  step() {
    const n = this.s.night!;
    return n.steps[n.idx];
  }
}
