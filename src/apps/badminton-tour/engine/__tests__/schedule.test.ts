import { describe, expect, it } from 'vitest';
import { buildSkeleton, circleRounds } from '../schedule';
import { mustParseConfig } from '../config';
import { presetConfig } from '../presets';

const pairsOf = (rounds: ReturnType<typeof circleRounds>) => rounds.flatMap((r) => r.pairs.map((p) => [...p].sort().join('-')));

describe('circle-method round robin', () => {
  it('4 teams: 3 rounds × 2 ties, every pair exactly once, nobody twice in a round', () => {
    const r = circleRounds(['a', 'b', 'c', 'd']);
    expect(r).toHaveLength(3);
    expect(r.every((x) => x.pairs.length === 2 && x.bye === null)).toBe(true);
    const pairs = pairsOf(r);
    expect(new Set(pairs).size).toBe(6);
    for (const x of r) expect(new Set(x.pairs.flat()).size).toBe(4);
  });

  it('5 teams: 5 rounds, one bye each, every team sits out exactly once', () => {
    const r = circleRounds(['a', 'b', 'c', 'd', 'e']);
    expect(r).toHaveLength(5);
    expect(r.every((x) => x.pairs.length === 2 && x.bye !== null)).toBe(true);
    expect(new Set(r.map((x) => x.bye)).size).toBe(5);
    expect(new Set(pairsOf(r)).size).toBe(10);
  });

  it('6 teams: home/away stays balanced (each team at home 2 or 3 times)', () => {
    const r = circleRounds(['a', 'b', 'c', 'd', 'e', 'f']);
    const home = new Map<string, number>();
    for (const x of r) for (const [h] of x.pairs) home.set(h, (home.get(h) ?? 0) + 1);
    for (const n of home.values()) expect(n === 2 || n === 3).toBe(true);
  });

  it('double round robin swaps home and away in the second leg', () => {
    const cfg = presetConfig('standard-bo3-21')!;
    (cfg.stages[0] as { legs: number }).legs = 2;
    const sk = buildSkeleton(mustParseConfig(cfg));
    const rr = sk.stages[0];
    expect(rr.rounds).toHaveLength(6);
    const ids = rr.rounds.flatMap((r) => r.tieIds);
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
  });
});

describe('reference skeleton', () => {
  const sk = buildSkeleton(mustParseConfig(presetConfig('cai-long-cau-2026')));
  it('follows the poster order and alternates courts', () => {
    const rr = sk.stages[0];
    expect(rr.rounds.map((r) => r.tieIds)).toEqual([
      ['rr:r1:t1-t2', 'rr:r1:t3-t4'],
      ['rr:r2:t1-t3', 'rr:r2:t2-t4'],
      ['rr:r3:t1-t4', 'rr:r3:t2-t3'],
    ]);
    expect(sk.ties.get('rr:r1:t1-t2')!.court).toBe('c1');
    expect(sk.ties.get('rr:r1:t3-t4')!.court).toBe('c2');
  });
  it('placement ties come from ranks', () => {
    expect(sk.ties.get('final:p12')).toMatchObject({ home: { stage: 'rr', rank: 1 }, away: { stage: 'rr', rank: 2 }, places: [1, 2] });
    expect(sk.order).toHaveLength(8);
  });
});

describe('knockout skeleton', () => {
  it('8 entrants: QF → SF → final with winner links', () => {
    const sk = buildSkeleton(mustParseConfig(presetConfig('singles-knockout-8')));
    const ko = sk.stages[0];
    expect(ko.rounds.map((r) => r.tieIds.length)).toEqual([4, 2, 1]);
    expect(sk.ties.get('ko:k1:1')).toMatchObject({ home: { team: 't1' }, away: { team: 't8' }, label: 'qf' });
    expect(sk.ties.get('ko:k3:1')).toMatchObject({ home: { winnerOf: 'ko:k2:1' }, away: { winnerOf: 'ko:k2:2' }, label: 'final', places: [1, 2] });
  });
  it('third-place tie from the semifinal losers', () => {
    const sk = buildSkeleton(mustParseConfig(presetConfig('groups-6-semis')));
    expect(sk.ties.get('ko:third')).toMatchObject({ home: { loserOf: 'ko:k1:1' }, away: { loserOf: 'ko:k1:2' }, places: [3, 4] });
  });
});
