import { describe, expect, it } from 'vitest';
import { computeStandings, stepsFor, type FinishedTie } from '../standings';
import type { Criterion, RankingRules } from '../config';

/** Tie where `home` won `m` matches to `n`, with rally points hp–ap. */
const tie = (home: string, away: string, m: number, n: number, hp = m * 25 + n * 15, ap = n * 25 + m * 15, games?: [number, number]): FinishedTie => ({
  home,
  away,
  winner: m > n ? 'home' : n > m ? 'away' : 'draw',
  matches: { home: m, away: n },
  games: { home: games?.[0] ?? m, away: games?.[1] ?? n },
  points: { home: hp, away: ap },
});
const rules = (order: Criterion[], headToHead: RankingRules['headToHead'] = 'two_only'): RankingRules => ({ points: { win: 1, draw: 0, loss: 0 }, order, headToHead });
const ranks = (s: ReturnType<typeof computeStandings>) => s.rows.map((r) => r.team);

describe('standings', () => {
  it('counts the table from finished ties', () => {
    const s = computeStandings(['a', 'b'], [tie('a', 'b', 2, 1, 70, 60)], rules(['points']));
    expect(s.rows[0]).toMatchObject({ team: 'a', rank: 1, played: 1, won: 1, points: 1, matchesWon: 2, matchesLost: 1, pointsFor: 70, pointsAgainst: 60 });
    expect(s.rows[1]).toMatchObject({ team: 'b', rank: 2, lost: 1, points: 0 });
  });

  // a and b are level on ties; each criterion alone must separate them as expected.
  const level: FinishedTie[] = [
    tie('a', 'c', 3, 0, 75, 30, [3, 0]), // a: strong win
    tie('b', 'a', 2, 1, 70, 66, [2, 1]), // b beat a (head-to-head)
    tie('b', 'c', 2, 1, 65, 64, [2, 1]),
    tie('c', 'd', 2, 1),
    tie('a', 'd', 3, 0, 75, 10, [3, 0]),
    tie('d', 'b', 2, 1, 70, 69, [2, 1]),
  ];
  // a: won 2 (c, d), lost to b; b: won 2 (a, c), lost to d.
  it.each<[Criterion, string]>([
    ['head_to_head', 'b'],
    ['matches_won', 'a'],
    ['match_diff', 'a'],
    ['game_diff', 'a'],
    ['point_diff', 'a'],
    ['points_scored', 'a'],
  ])('%s alone separates two level teams', (c, first) => {
    const s = computeStandings(['a', 'b', 'c', 'd'], level, rules(['points', c]));
    const top = ranks(s).slice(0, 2);
    expect(top[0]).toBe(first);
    expect(s.steps.some((x) => x.criterion === c)).toBe(true);
  });

  it('ties_won is the same as points when a win is 1 point', () => {
    const s = computeStandings(['a', 'b', 'c', 'd'], level, rules(['ties_won', 'head_to_head']));
    expect(ranks(s).slice(0, 2)).toEqual(['b', 'a']);
  });

  it('three-way tie: head-to-head skipped (BWF two_only), match difference splits, then head-to-head decides the last two', () => {
    const ties = [
      tie('a', 'b', 2, 1), // a > b
      tie('b', 'c', 2, 1), // b > c
      tie('c', 'a', 2, 1), // c > a  (a circle: no head-to-head winner among 3)
      tie('a', 'd', 3, 0),
      tie('b', 'd', 2, 1),
      tie('c', 'd', 2, 1),
    ];
    const s = computeStandings(['a', 'b', 'c', 'd'], ties, rules(['points', 'head_to_head', 'match_diff', 'point_diff', 'manual']));
    expect(ranks(s)).toEqual(['a', 'b', 'c', 'd']);
    const why = stepsFor('b', s.steps).map((x) => x.criterion);
    expect(why).toEqual(['points', 'match_diff', 'head_to_head']);
    expect(s.unresolved).toEqual([]);
  });

  it('mini-league head-to-head among three level teams', () => {
    // a, b, c each 2 wins, but among themselves a beat b and c.
    const ties = [tie('a', 'b', 2, 1), tie('a', 'c', 2, 1), tie('b', 'c', 2, 1), tie('d', 'a', 2, 1), tie('b', 'd', 2, 1), tie('c', 'd', 2, 1), tie('c', 'e', 2, 1), tie('d', 'e', 2, 1)];
    const s = computeStandings(['a', 'b', 'c', 'd'], ties, rules(['points', 'head_to_head'], 'mini_league'));
    expect(ranks(s).slice(0, 3)).toEqual(['a', 'b', 'c']);
  });

  it('nothing separates → unresolved until a manual order is recorded', () => {
    const ties = [tie('a', 'b', 2, 1, 60, 60, [2, 1]), tie('b', 'c', 2, 1, 60, 60, [2, 1]), tie('c', 'a', 2, 1, 60, 60, [2, 1])];
    const r = rules(['points', 'head_to_head', 'match_diff', 'point_diff', 'manual']);
    const s = computeStandings(['a', 'b', 'c'], ties, r);
    expect(s.unresolved).toEqual([['a', 'b', 'c']]);
    const m = computeStandings(['a', 'b', 'c'], ties, r, ['c', 'a', 'b']);
    expect(ranks(m)).toEqual(['c', 'a', 'b']);
    expect(m.unresolved).toEqual([]);
  });
});
