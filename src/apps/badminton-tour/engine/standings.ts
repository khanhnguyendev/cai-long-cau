/**
 * Standings of a round robin (or one group), always recomputed from finished ties.
 * Criteria are applied in config order. When a criterion splits a level group, each
 * sub-group restarts from the first criterion, so head-to-head ("two_only") applies as
 * soon as exactly two teams remain level (BWF). Every split is recorded for "Vì sao?".
 */
import type { Criterion, RankingRules } from './config';
import type { GameScore } from './scoring';

export interface FinishedTie {
  home: string;
  away: string;
  winner: 'home' | 'away' | 'draw';
  matches: GameScore;
  games: GameScore;
  points: GameScore;
}

export interface StandingRow {
  team: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  matchesWon: number;
  matchesLost: number;
  gamesWon: number;
  gamesLost: number;
  pointsFor: number;
  pointsAgainst: number;
}

/** One split: among these teams, this criterion gave these values (higher ranks first). */
export interface RankStep {
  criterion: Criterion;
  among: string[];
  values: Record<string, number>;
}

export interface Standings {
  rows: StandingRow[];
  steps: RankStep[];
  /** Groups no criterion could separate (need a manual decision); listed in rank order. */
  unresolved: string[][];
}

export function computeStandings(teams: string[], ties: FinishedTie[], rules: RankingRules, manual: string[] | null = null): Standings {
  const rows = new Map<string, StandingRow>(
    teams.map((t) => [t, { team: t, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, points: 0, matchesWon: 0, matchesLost: 0, gamesWon: 0, gamesLost: 0, pointsFor: 0, pointsAgainst: 0 }]),
  );
  const mine = ties.filter((t) => rows.has(t.home) && rows.has(t.away));
  for (const t of mine) {
    for (const side of ['home', 'away'] as const) {
      const opp = side === 'home' ? 'away' : 'home';
      const r = rows.get(t[side])!;
      r.played++;
      if (t.winner === 'draw') {
        r.drawn++;
        r.points += rules.points.draw;
      } else if (t.winner === side) {
        r.won++;
        r.points += rules.points.win;
      } else {
        r.lost++;
        r.points += rules.points.loss;
      }
      r.matchesWon += t.matches[side];
      r.matchesLost += t.matches[opp];
      r.gamesWon += t.games[side];
      r.gamesLost += t.games[opp];
      r.pointsFor += t.points[side];
      r.pointsAgainst += t.points[opp];
    }
  }

  const steps: RankStep[] = [];
  const unresolved: string[][] = [];
  const seed = (t: string) => teams.indexOf(t);

  const value = (c: Criterion, t: string, group: string[]): number | null => {
    const r = rows.get(t)!;
    switch (c) {
      case 'points':
        return r.points;
      case 'ties_won':
        return r.won;
      case 'matches_won':
        return r.matchesWon;
      case 'match_diff':
        return r.matchesWon - r.matchesLost;
      case 'game_diff':
        return r.gamesWon - r.gamesLost;
      case 'point_diff':
        return r.pointsFor - r.pointsAgainst;
      case 'points_scored':
        return r.pointsFor;
      case 'head_to_head': {
        if (rules.headToHead === 'two_only' && group.length !== 2) return null;
        let pts = 0;
        for (const x of mine) {
          if (!group.includes(x.home) || !group.includes(x.away)) continue;
          if (x.home !== t && x.away !== t) continue;
          const side = x.home === t ? 'home' : 'away';
          pts += x.winner === 'draw' ? rules.points.draw : x.winner === side ? rules.points.win : rules.points.loss;
        }
        return pts;
      }
      case 'manual': {
        if (!manual || !group.every((g) => manual.includes(g))) return null;
        return -manual.indexOf(t);
      }
    }
  };

  const rank = (group: string[]): string[] => {
    if (group.length <= 1) return group;
    for (const c of rules.order) {
      const vals = group.map((t) => value(c, t, group));
      if (vals.some((v) => v === null)) continue;
      const distinct = new Set(vals);
      if (distinct.size === 1) continue;
      const values: Record<string, number> = {};
      group.forEach((t, i) => (values[t] = vals[i]!));
      steps.push({ criterion: c, among: [...group], values });
      const buckets = [...distinct].sort((a, b) => b! - a!).map((v) => group.filter((t) => values[t] === v));
      return buckets.flatMap((b) => rank(b));
    }
    const sorted = [...group].sort((a, b) => seed(a) - seed(b));
    unresolved.push(sorted);
    return sorted;
  };

  const ordered = rank([...teams].sort((a, b) => seed(a) - seed(b)));
  const out = ordered.map((t, i) => ({ ...rows.get(t)!, rank: i + 1 }));
  return { rows: out, steps, unresolved };
}

/** The splits that decided this team's place (for "Vì sao?"). */
export function stepsFor(team: string, steps: RankStep[]): RankStep[] {
  return steps.filter((s) => s.among.includes(team));
}
