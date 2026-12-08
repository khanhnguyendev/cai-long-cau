/** A tie: the matches between two teams, and who won it under the tie format. */
import type { TieFormat } from './config';
import type { GameScore, MatchOutcome, Side } from './scoring';

export type TieStatus = 'pending' | 'scheduled' | 'live' | 'done';

export interface TieOutcome {
  status: TieStatus;
  /** Matches won per side. */
  matches: GameScore;
  games: GameScore;
  points: GameScore;
  /** Per match (format order): false when it is a dead rubber that will not be played. */
  played: boolean[];
  /** Side that has already won, even if dead rubbers remain. */
  decided: Side | 'draw' | null;
  winner: Side | 'draw' | null;
}

/** `outcomes` in format order; null when the teams are not known yet. */
export function computeTie(format: TieFormat, outcomes: MatchOutcome[] | null): TieOutcome {
  const zero = () => ({ home: 0, away: 0 });
  if (!outcomes) return { status: 'pending', matches: zero(), games: zero(), points: zero(), played: format.matches.map(() => true), decided: null, winner: null };

  const n = format.matches.length;
  const matches = zero();
  const games = zero();
  const points = zero();
  const played = outcomes.map(() => true);
  let decided: Side | null = null;

  outcomes.forEach((o, i) => {
    if (decided && !format.playDeadRubbers && o.status === 'scheduled') {
      played[i] = false;
      return;
    }
    if (o.status !== 'done') return;
    matches[o.winner!]++;
    games.home += o.gamesWon.home;
    games.away += o.gamesWon.away;
    points.home += o.pointsFor.home;
    points.away += o.pointsFor.away;
    if (format.decide === 'majority' && !decided) {
      if (matches.home > n / 2) decided = 'home';
      else if (matches.away > n / 2) decided = 'away';
    }
  });

  const counted = outcomes.filter((_, i) => played[i]);
  const allDone = counted.every((o) => o.status === 'done');
  const anyStarted = outcomes.some((o) => o.status !== 'scheduled');
  let winner: Side | 'draw' | null = null;
  if (allDone) {
    const [h, a] = format.decide === 'majority' ? [matches.home, matches.away] : [points.home, points.away];
    winner = h > a ? 'home' : a > h ? 'away' : 'draw';
  }
  return {
    status: allDone ? 'done' : anyStarted ? 'live' : 'scheduled',
    matches,
    games,
    points,
    played,
    decided: decided ?? winner,
    winner,
  };
}
