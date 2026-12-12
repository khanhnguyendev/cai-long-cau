import { describe, expect, it } from 'vitest';
import { drawGroups, drawTeams, levelKind, parseRoster, strengths, type RosterEntry } from '../draw';

const SLOTS = ['A', 'B', 'C', 'D', 'E'];
const roster = (levels: (string | null)[]): RosterEntry[] => levels.map((level, i) => ({ name: `P${i + 1}`, level, line: i + 1 }));

describe('parseRoster', () => {
  it('reads separators, trailing numbers, list markers; a trailing letter needs a separator', () => {
    const r = parseRoster('1. An, 5\nBình\t3\n- Chi | B+\nDũng 4.5\n\nNguyễn Văn A\nGiang - 2');
    expect(r.map((e) => [e.name, e.level])).toEqual([
      ['An', '5'],
      ['Bình', '3'],
      ['Chi', 'B+'],
      ['Dũng', '4.5'],
      ['Nguyễn Văn A', null],
      ['Giang', '2'],
    ]);
    expect(r[4].line).toBe(6);
  });

  it('detects the kind of levels', () => {
    expect(levelKind(parseRoster('a, 1\nb, 2'))).toBe('number');
    expect(levelKind(parseRoster('a, A\nb, b-'))).toBe('letter');
    expect(levelKind(parseRoster('a\nb'))).toBe('none');
    expect(levelKind(parseRoster('a, 1\nb, A'))).toBe('mixed');
  });
});

describe('strengths follow the admin answer', () => {
  it('high_best, low_best, letters, list order', () => {
    const e = roster(['1', '3', '2']);
    expect((strengths(e, 'high_best') as { values: number[] }).values).toEqual([1, 3, 2]);
    expect((strengths(e, 'low_best') as { values: number[] }).values).toEqual([-1, -3, -2]);
    expect((strengths(e, 'list_order') as { values: number[] }).values).toEqual([3, 2, 1]);
    const l = strengths(roster(['A', 'B+', 'B', 'C-']), 'letter_a_best') as { values: number[] };
    expect([...l.values].sort((a, b) => b - a)).toEqual(l.values);
  });

  it('reports the first bad line', () => {
    expect(strengths(roster(['1', null]), 'high_best')).toEqual({ ok: false, error: { code: 'level_missing', line: 2 } });
    expect(strengths(roster(['1', 'A']), 'low_best')).toEqual({ ok: false, error: { code: 'level_not_number', line: 2 } });
    expect(strengths(roster(['A', '3']), 'letter_a_best')).toEqual({ ok: false, error: { code: 'level_not_letter', line: 2 } });
  });
});

describe('drawTeams', () => {
  // 20 players, levels 1..5 four times each: 4 teams × 5 slots
  const levels = Array.from({ length: 20 }, (_, i) => String((i % 5) + 1));
  const base = { entries: roster(levels), order: 'high_best' as const, teams: 4, slots: SLOTS, slotMethod: 'by_level' as const };

  it('needs exactly teams × slots players and unique names', () => {
    expect(drawTeams({ ...base, entries: roster(levels.slice(1)), method: 'random', seed: 1 })).toEqual({ ok: false, error: { code: 'wrong_count', need: 20, got: 19 } });
    const dup = roster(levels);
    dup[3].name = 'p1';
    expect(drawTeams({ ...base, entries: dup, method: 'random', seed: 1 })).toMatchObject({ ok: false, error: { code: 'duplicate_name', line: 4 } });
  });

  it('every player is placed exactly once, in every method', () => {
    for (const method of ['balanced', 'tiers', 'random'] as const) {
      const r = drawTeams({ ...base, method, seed: 7 });
      if (!r.ok) throw new Error(r.error.code);
      expect(r.teams).toHaveLength(4);
      const names = r.teams.flatMap((t) => SLOTS.map((s) => t.players[s]));
      expect(new Set(names).size).toBe(20);
    }
  });

  it('tiers and balanced: one player of each level per team, strongest in slot A', () => {
    for (const method of ['balanced', 'tiers'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const r = drawTeams({ ...base, method, seed });
        if (!r.ok) throw new Error(r.error.code);
        for (const t of r.teams) expect(SLOTS.map((s) => t.levels[s])).toEqual(['5', '4', '3', '2', '1']);
      }
    }
  });

  it('low_best flips the order: level 1 goes to slot A', () => {
    const r = drawTeams({ ...base, order: 'low_best', method: 'tiers', seed: 3 });
    if (!r.ok) throw new Error(r.error.code);
    for (const t of r.teams) expect(t.levels.A).toBe('1');
  });

  it('balanced keeps team totals closer than tiers alone', () => {
    // uneven levels so the tier draw alone is lopsided
    const uneven = roster(['10', '9', '5', '1', '8', '8', '7', '2', '6', '6', '3', '3', '5', '4', '4', '1']);
    const spreadOf = (method: 'balanced' | 'tiers', seed: number) => {
      const r = drawTeams({ entries: uneven, order: 'high_best', teams: 4, slots: ['A', 'B', 'C', 'D'], slotMethod: 'random', method, seed });
      if (!r.ok) throw new Error(r.error.code);
      const s = r.teams.map((t) => t.strength);
      return Math.max(...s) - Math.min(...s);
    };
    let worse = 0;
    for (let seed = 1; seed <= 30; seed++) if (spreadOf('balanced', seed) > spreadOf('tiers', seed)) worse++;
    expect(worse).toBe(0);
    for (let seed = 1; seed <= 30; seed++) expect(spreadOf('balanced', seed)).toBeLessThanOrEqual(3);
  });

  it('same seed → same draw; another seed → (almost always) another draw', () => {
    const a = drawTeams({ ...base, method: 'balanced', seed: 42 });
    expect(drawTeams({ ...base, method: 'balanced', seed: 42 })).toEqual(a);
    expect(drawTeams({ ...base, method: 'balanced', seed: 43 })).not.toEqual(a);
  });
});

describe('drawGroups', () => {
  it('balanced snakes strongest teams across groups', () => {
    const g = drawGroups([60, 50, 40, 30, 20, 10], [3, 3], 'balanced', 1);
    expect(g.map((x) => [...x].sort())).toEqual([
      [0, 3, 4],
      [1, 2, 5],
    ]);
  });

  it('random fills the sizes with every team once', () => {
    const g = drawGroups([0, 0, 0, 0, 0, 0, 0], [4, 3], 'random', 9);
    expect(g.map((x) => x.length)).toEqual([4, 3]);
    expect(new Set(g.flat()).size).toBe(7);
  });

  it('balanced handles uneven sizes', () => {
    const g = drawGroups([7, 6, 5, 4, 3, 2, 1], [4, 3], 'balanced', 2);
    expect(g.map((x) => x.length)).toEqual([4, 3]);
    expect(new Set(g.flat()).size).toBe(7);
  });
});
