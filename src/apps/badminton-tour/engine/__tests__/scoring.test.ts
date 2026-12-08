import { describe, expect, it } from 'vitest';
import { computeMatch, emptyRecord, isGameOver, isValidFinalGame, validateResult, type MatchRecord, type Side } from '../scoring';
import { BO3, R25 } from './helpers';

const rec = (seq: string, extra: Partial<MatchRecord> = {}): MatchRecord => ({
  ...emptyRecord(),
  points: [...seq].map((c) => (c === 'h' ? 'home' : 'away') as Side),
  ...extra,
});
const level = (n: number) => 'ha'.repeat(n);

describe('rally to 25, win by 2, cap 30 (reference)', () => {
  it('25–23 ends the game; 25–24 does not', () => {
    expect(isGameOver(25, 23, R25)).toBe(true);
    expect(isGameOver(25, 24, R25)).toBe(false);
    expect(isGameOver(24, 22, R25)).toBe(false);
  });

  it('deuce: 24–24 → 26–24', () => {
    const m = computeMatch(rec(level(24) + 'hh'), R25);
    expect(m.status).toBe('done');
    expect(m.games).toEqual([{ home: 26, away: 24 }]);
    expect(m.winner).toBe('home');
  });

  it('29–29 → the next point wins, 30–29', () => {
    const at2929 = computeMatch(rec(level(29)), R25);
    expect(at2929.status).toBe('live');
    expect(at2929.games[0]).toEqual({ home: 29, away: 29 });
    const m = computeMatch(rec(level(29) + 'a'), R25);
    expect(m.games).toEqual([{ home: 29, away: 30 }]);
    expect(m.winner).toBe('away');
  });

  it('points after the match is over are ignored and counted', () => {
    const m = computeMatch(rec('h'.repeat(25) + 'aa'), R25);
    expect(m.games).toEqual([{ home: 25, away: 0 }]);
    expect(m.ignoredPoints).toBe(2);
  });

  it('valid final scores', () => {
    for (const [h, a] of [[25, 0], [25, 23], [26, 24], [29, 27], [30, 28], [30, 29], [0, 25]]) expect(isValidFinalGame({ home: h, away: a }, R25), `${h}-${a}`).toBe(true);
    for (const [h, a] of [[25, 24], [24, 20], [27, 24], [31, 29], [30, 30], [26, 20], [30, 27]]) expect(isValidFinalGame({ home: h, away: a }, R25), `${h}-${a}`).toBe(false);
  });

  it('server follows the rally winner', () => {
    expect(computeMatch(rec('hha'), R25).server).toBe('away');
    expect(computeMatch({ ...emptyRecord(), started: true, firstServer: 'away' }, R25).server).toBe('away');
  });
});

describe('best of 3 to 21 (standard preset)', () => {
  const g = (h: number, a: number) => (h > a ? level(a) + 'h'.repeat(h - a) : level(h) + 'a'.repeat(a - h));

  it('2–0', () => {
    const m = computeMatch(rec(g(21, 15) + g(21, 19)), BO3);
    expect(m.status).toBe('done');
    expect(m.gamesWon).toEqual({ home: 2, away: 0 });
    expect(m.games).toEqual([{ home: 21, away: 15 }, { home: 21, away: 19 }]);
  });

  it('2–1 with a 30–29 decider', () => {
    const m = computeMatch(rec(g(21, 15) + g(18, 21) + level(29) + 'h'), BO3);
    expect(m.gamesWon).toEqual({ home: 2, away: 1 });
    expect(m.games[2]).toEqual({ home: 30, away: 29 });
    expect(m.pointsFor).toEqual({ home: 21 + 18 + 30, away: 15 + 21 + 29 });
  });

  it('1–1 is still live, with a fresh game in progress', () => {
    const m = computeMatch(rec(g(21, 15) + g(18, 21)), BO3);
    expect(m.status).toBe('live');
    expect(m.games).toHaveLength(3);
    expect(m.games[2]).toEqual({ home: 0, away: 0 });
  });

  it('change of ends at 11 in the deciding game only', () => {
    expect(computeMatch(rec('h'.repeat(11)), BO3).changeEnds).toBe(false);
    expect(computeMatch(rec(g(21, 15) + g(18, 21) + 'h'.repeat(11)), BO3).changeEnds).toBe(true);
    expect(computeMatch(rec(g(21, 15) + g(18, 21) + 'h'.repeat(12)), BO3).changeEnds).toBe(false);
  });

  it('quick-entry results are validated as a whole match', () => {
    expect(validateResult([{ home: 21, away: 10 }, { home: 21, away: 12 }], BO3)).toBeNull();
    expect(validateResult([{ home: 21, away: 10 }], BO3)).toBe('result_incomplete');
    expect(validateResult([{ home: 21, away: 10 }, { home: 21, away: 12 }, { home: 5, away: 21 }], BO3)).toBe('result_too_many_games');
    expect(validateResult([{ home: 21, away: 20 }, { home: 21, away: 12 }], BO3)).toBe('result_invalid_game');
  });
});

describe('walkover and retirement', () => {
  it('walkover credits target scores (configurable)', () => {
    const m = computeMatch({ ...emptyRecord(), walkover: 'away' }, BO3);
    expect(m).toMatchObject({ status: 'done', winner: 'away', endedBy: 'walkover', gamesWon: { home: 0, away: 2 }, pointsFor: { home: 0, away: 42 } });
    expect(computeMatch({ ...emptyRecord(), walkover: 'home' }, { ...R25, walkoverCountsPoints: false }).pointsFor).toEqual({ home: 0, away: 0 });
  });

  it('retirement keeps the score and gives the match to the opponent', () => {
    const m = computeMatch(rec('hhha', { retired: { side: 'home', atPoint: 4 } }), R25);
    expect(m).toMatchObject({ status: 'done', winner: 'away', endedBy: 'retired', games: [{ home: 3, away: 1 }] });
  });
});
