/**
 * One match: rally points → games → match, under a ScoringRule from the config.
 * A match is always recomputed from its record (the point list plus any override), so a rule
 * change in the config is applied to existing points without migrating anything.
 */
import type { ScoringRule } from './config';

export type Side = 'home' | 'away';
export const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

export interface GameScore {
  home: number;
  away: number;
}

/** Everything recorded about one match, folded from the event log. */
export interface MatchRecord {
  points: Side[];
  firstServer: Side | null;
  started: boolean;
  /** Admin quick entry / correction: final game scores replace the points. */
  result: GameScore[] | null;
  walkover: Side | null; // winner by walkover
  retired: { side: Side; atPoint: number } | null; // side that retired, after N points
}

export const emptyRecord = (): MatchRecord => ({ points: [], firstServer: null, started: false, result: null, walkover: null, retired: null });

export type MatchStatus = 'scheduled' | 'live' | 'done';
export type EndedBy = 'play' | 'result' | 'walkover' | 'retired';

export interface MatchOutcome {
  status: MatchStatus;
  /** Completed games, then the game in progress (if live). */
  games: GameScore[];
  gamesWon: GameScore;
  winner: Side | null;
  endedBy: EndedBy | null;
  /** Who serves the next rally (rally scoring: the winner of the last rally). */
  server: Side | null;
  /** Players should change ends now (just reached the change point in the deciding game). */
  changeEnds: boolean;
  /** Points scored after the match was already over (e.g. after a rule change); ignored. */
  ignoredPoints: number;
  /** Rally points counted for the standings (0 for a walkover that does not count points). */
  pointsFor: GameScore;
}

export const gamesNeeded = (r: ScoringRule) => Math.ceil(r.bestOf / 2);

/** True when a game at this score is over under the rule. */
export function isGameOver(h: number, a: number, r: ScoringRule): boolean {
  const hi = Math.max(h, a);
  const lo = Math.min(h, a);
  if (r.cap !== null && hi >= r.cap) return true;
  return hi >= r.pointsToWin && hi - lo >= r.winBy;
}

/** A final game score that can actually happen: someone won it, and only on the last rally. */
export function isValidFinalGame(g: GameScore, r: ScoringRule): boolean {
  const { home: h, away: a } = g;
  if (h === a || h < 0 || a < 0 || !Number.isInteger(h) || !Number.isInteger(a)) return false;
  if (!isGameOver(h, a, r)) return false;
  const before = h > a ? isGameOver(h - 1, a, r) : isGameOver(h, a - 1, r);
  return !before;
}

/** Validate a full quick-entry result: valid games, and the match ends exactly on the last one. */
export function validateResult(games: GameScore[], r: ScoringRule): string | null {
  if (!games.length) return 'result_empty';
  const need = gamesNeeded(r);
  const won: GameScore = { home: 0, away: 0 };
  for (let i = 0; i < games.length; i++) {
    if (won.home === need || won.away === need) return 'result_too_many_games';
    if (!isValidFinalGame(games[i], r)) return 'result_invalid_game';
    if (games[i].home > games[i].away) won.home++;
    else won.away++;
  }
  if (won.home !== need && won.away !== need) return 'result_incomplete';
  return null;
}

function inDecidingGame(gamesWon: GameScore, r: ScoringRule) {
  const need = gamesNeeded(r);
  return gamesWon.home === need - 1 && gamesWon.away === need - 1;
}

/** Recompute a match from its record. */
export function computeMatch(rec: MatchRecord, r: ScoringRule): MatchOutcome {
  const need = gamesNeeded(r);

  if (rec.walkover) {
    const w = rec.walkover;
    const games: GameScore[] = Array.from({ length: need }, () => (w === 'home' ? { home: r.pointsToWin, away: 0 } : { home: 0, away: r.pointsToWin }));
    const pts = r.walkoverCountsPoints ? sum(games) : { home: 0, away: 0 };
    return { status: 'done', games, gamesWon: w === 'home' ? { home: need, away: 0 } : { home: 0, away: need }, winner: w, endedBy: 'walkover', server: null, changeEnds: false, ignoredPoints: 0, pointsFor: pts };
  }

  if (rec.result) {
    const won = { home: 0, away: 0 };
    for (const g of rec.result) won[g.home > g.away ? 'home' : 'away']++;
    const winner: Side = won.home > won.away ? 'home' : 'away';
    return { status: 'done', games: rec.result.map((g) => ({ ...g })), gamesWon: won, winner, endedBy: 'result', server: null, changeEnds: false, ignoredPoints: 0, pointsFor: sum(rec.result) };
  }

  const pts = rec.retired ? rec.points.slice(0, rec.retired.atPoint) : rec.points;
  const games: GameScore[] = [{ home: 0, away: 0 }];
  const won: GameScore = { home: 0, away: 0 };
  let winner: Side | null = null;
  let ignored = 0;
  let changeEnds = false;
  let server: Side | null = rec.firstServer ?? (rec.started || pts.length ? 'home' : null);
  for (const side of pts) {
    if (winner) {
      ignored++;
      continue;
    }
    const g = games[games.length - 1];
    g[side]++;
    server = side;
    changeEnds = r.changeEndsAt !== null && inDecidingGame(won, r) && Math.max(g.home, g.away) === r.changeEndsAt && g[side] === r.changeEndsAt && g[other(side)] < r.changeEndsAt;
    if (isGameOver(g.home, g.away, r)) {
      won[side]++;
      if (won[side] === need) winner = side;
      else games.push({ home: 0, away: 0 });
      changeEnds = !winner; // ends change between games
    }
  }

  if (rec.retired && !winner) {
    const w = other(rec.retired.side);
    const last = games[games.length - 1];
    if (last.home === 0 && last.away === 0 && games.length > 1) games.pop();
    return { status: 'done', games, gamesWon: won, winner: w, endedBy: 'retired', server: null, changeEnds: false, ignoredPoints: ignored, pointsFor: sum(games) };
  }
  if (winner) {
    return { status: 'done', games, gamesWon: won, winner, endedBy: 'play', server: null, changeEnds: false, ignoredPoints: ignored, pointsFor: sum(games) };
  }
  const live = rec.started || pts.length > 0;
  return { status: live ? 'live' : 'scheduled', games: live ? games : [], gamesWon: won, winner: null, endedBy: null, server: live ? server : null, changeEnds, ignoredPoints: ignored, pointsFor: sum(games) };
}

function sum(games: GameScore[]): GameScore {
  return games.reduce((t, g) => ({ home: t.home + g.home, away: t.away + g.away }), { home: 0, away: 0 });
}

/** Whether the next rally can end the game for each side ("game point"; both at 29–29 with cap 30). */
export function gamePoint(g: GameScore, r: ScoringRule): { home: boolean; away: boolean } {
  return { home: isGameOver(g.home + 1, g.away, r), away: isGameOver(g.home, g.away + 1, r) };
}
