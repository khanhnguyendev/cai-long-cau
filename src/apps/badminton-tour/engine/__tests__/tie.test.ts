import { describe, expect, it } from 'vitest';
import { computeMatch, emptyRecord, type MatchOutcome } from '../scoring';
import { computeTie } from '../tie';
import type { TieFormat } from '../config';
import { R25 } from './helpers';

const won = (side: 'home' | 'away', loser = 15): MatchOutcome =>
  computeMatch({ ...emptyRecord(), result: [side === 'home' ? { home: 25, away: loser } : { home: loser, away: 25 }] }, R25);
const unplayed = (): MatchOutcome => computeMatch(emptyRecord(), R25);
const fmt = (playDeadRubbers: boolean, decide: TieFormat['decide'] = 'majority'): TieFormat => ({
  matches: ['AB', 'DE', 'AC'].map((code) => ({ code, discipline: 'MD' as const, lineup: { slots: ['A', 'B'] }, scoring: 'r' })),
  decide,
  playDeadRubbers,
});

describe('tie result', () => {
  it('2–0 with dead rubbers on: decided, but not done until the 3rd match is played', () => {
    const t = computeTie(fmt(true), [won('home'), won('home'), unplayed()]);
    expect(t.decided).toBe('home');
    expect(t.status).toBe('live');
    expect(t.winner).toBeNull();
    expect(t.played).toEqual([true, true, true]);
    const done = computeTie(fmt(true), [won('home'), won('home'), won('away', 20)]);
    expect(done).toMatchObject({ status: 'done', winner: 'home', matches: { home: 2, away: 1 } });
    expect(done.points).toEqual({ home: 25 + 25 + 20, away: 15 + 15 + 25 });
  });

  it('2–0 with dead rubbers off: the 3rd match is skipped and the tie is done', () => {
    const t = computeTie(fmt(false), [won('away'), won('away'), unplayed()]);
    expect(t).toMatchObject({ status: 'done', winner: 'away', matches: { home: 0, away: 2 }, played: [true, true, false] });
  });

  it('2–1', () => {
    expect(computeTie(fmt(false), [won('home'), won('away'), won('home')])).toMatchObject({ status: 'done', winner: 'home', matches: { home: 2, away: 1 } });
  });

  it('total points decides when configured (the side with fewer match wins can win)', () => {
    const t = computeTie(fmt(true, 'total_points'), [won('home', 23), won('home', 23), won('away', 0)]);
    expect(t.points).toEqual({ home: 50, away: 71 });
    expect(t.winner).toBe('away');
  });

  it('unknown teams → pending', () => {
    expect(computeTie(fmt(true), null).status).toBe('pending');
  });
});
