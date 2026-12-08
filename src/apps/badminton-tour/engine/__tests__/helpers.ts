import { mustParseConfig, type ScoringRule, type TournamentConfigInput } from '../config';
import { presetConfig } from '../presets';
import { applyEvent, derive, emptyLog, validateEvent, type Log, type Role, type TourEvent, type TournamentState } from '../tournament';
import type { Side } from '../scoring';

export const R25: ScoringRule = { bestOf: 1, pointsToWin: 25, winBy: 2, cap: 30, changeEndsAt: null, walkoverCountsPoints: true };
export const BO3: ScoringRule = { bestOf: 3, pointsToWin: 21, winBy: 2, cap: 30, changeEndsAt: 11, walkoverCountsPoints: true };

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tournament driven through validated events, like the server does. */
export class Sim {
  log: Log = emptyLog();
  events: TourEvent[] = [];
  state!: TournamentState;

  constructor(config: TournamentConfigInput | string) {
    const cfg = typeof config === 'string' ? presetConfig(config)! : config;
    mustParseConfig(cfg);
    this.ok({ type: 'config_set', config: cfg }, 'admin');
  }

  try(ev: TourEvent, role: Role = 'referee'): string | null {
    const err = validateEvent(this.log, this.events.length ? this.state : null, ev, role);
    if (err) return err;
    this.events.push(ev);
    applyEvent(this.log, ev);
    this.state = derive(this.log)!;
    return null;
  }

  ok(ev: TourEvent, role: Role = 'referee') {
    const err = this.try(ev, role);
    if (err) throw new Error(`${ev.type} rejected: ${err}`);
    return this;
  }

  points(matchId: string, seq: string) {
    for (const ch of seq) this.ok({ type: 'point', matchId, side: ch === 'h' ? 'home' : 'away' });
    return this;
  }

  /** Play a game to a final score, alternating so the winner takes the last rally. */
  game(matchId: string, home: number, away: number) {
    const winner: Side = home > away ? 'home' : 'away';
    const w = Math.max(home, away);
    const l = Math.min(home, away);
    // Loser first, level all the way to l–l, then the winner runs out: no earlier score can end the game.
    const loser: Side = winner === 'home' ? 'away' : 'home';
    const seq: Side[] = [];
    for (let i = 0; i < l; i++) seq.push(loser, winner);
    for (let i = l; i < w; i++) seq.push(winner);
    for (const s of seq) this.ok({ type: 'point', matchId, side: s });
    return this;
  }

  result(matchId: string, games: [number, number][]) {
    return this.ok({ type: 'match_result_set', matchId, games: games.map(([home, away]) => ({ home, away })) }, 'admin');
  }

  /** Quick-enter a whole tie: per match [home, away] single-game scores. */
  tie(tieId: string, scores: [number, number][]) {
    const t = this.state.ties[tieId];
    if (!t) throw new Error(`no tie ${tieId}`);
    t.matchIds.forEach((m, i) => {
      if (scores[i]) this.result(m, [scores[i]]);
    });
    return this;
  }

  rank(stage: string, group: string | null = null) {
    return this.state.stages.find((s) => s.id === stage)!.tables.find((t) => t.groupId === group)!.rows.map((r) => r.team);
  }
}
