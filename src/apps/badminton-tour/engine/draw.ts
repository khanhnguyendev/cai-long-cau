/**
 * Random team and group draw from a pasted player list with levels. The admin answers two
 * questions first, because the same list means different things in different groups:
 *   1. how the levels are ordered (a bigger number is better, a smaller one, A is best, the
 *      list is already sorted, or no levels at all);
 *   2. how to split (balanced totals, one player from each level tier per team, or fully random),
 *      plus where players go in the slots and how teams are drawn into groups.
 * Pure module: no I/O. Every draw takes a seed, so "draw again" is a new seed and a draw can be
 * reproduced in tests.
 */

export type LevelOrder = 'high_best' | 'low_best' | 'letter_a_best' | 'list_order' | 'none';
export type TeamMethod = 'balanced' | 'tiers' | 'random';
export type SlotMethod = 'by_level' | 'random';
export type GroupMethod = 'balanced' | 'random' | 'keep';

export interface RosterEntry {
  name: string;
  /** Raw level as typed, or null when the line had none. */
  level: string | null;
  /** 1-based line in the pasted text, for messages. */
  line: number;
}

/** What the levels in a list look like, to suggest (never pick) an answer to question 1. */
export type LevelKind = 'number' | 'letter' | 'mixed' | 'none';

const SEP = /\s*(?:\t|,|;|\||\s-\s)\s*/;
const NUMBER = /^[+-]?\d+(?:[.,]\d+)?$/;
const LETTER = /^[A-Za-z][+-]?$/;

/**
 * One player per line: "Name, level" (tab, comma, semicolon, "|" or " - " separate them), or
 * "Name 3" with a trailing number. A trailing letter needs a separator, so "Nguyễn Văn A" stays a
 * name. Leading list markers ("1.", "-", "•") are dropped; blank lines are skipped.
 */
export function parseRoster(text: string): RosterEntry[] {
  const out: RosterEntry[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const s = raw.replace(/^\s*(?:\d+[.)]\s+|[-•*]\s+)/, '').trim();
    if (!s) return;
    const parts = s.split(SEP).filter(Boolean);
    if (parts.length >= 2) {
      const level = parts[parts.length - 1];
      out.push({ name: parts.slice(0, -1).join(' ').trim(), level, line: i + 1 });
      return;
    }
    const m = /^(.*\S)\s+([+-]?\d+(?:[.,]\d+)?)$/.exec(s);
    if (m) out.push({ name: m[1], level: m[2], line: i + 1 });
    else out.push({ name: s, level: null, line: i + 1 });
  });
  return out;
}

export function levelKind(entries: RosterEntry[]): LevelKind {
  const levels = entries.map((e) => e.level).filter((l): l is string => l !== null);
  if (!levels.length) return 'none';
  if (levels.every((l) => NUMBER.test(l))) return 'number';
  if (levels.every((l) => LETTER.test(l))) return 'letter';
  return 'mixed';
}

export type StrengthError = { code: 'level_missing' | 'level_not_number' | 'level_not_letter'; line: number };

/** Strength per entry (bigger = stronger) under the admin's answer to question 1. */
export function strengths(entries: RosterEntry[], order: LevelOrder): { ok: true; values: number[] } | { ok: false; error: StrengthError } {
  if (order === 'none') return { ok: true, values: entries.map(() => 0) };
  if (order === 'list_order') return { ok: true, values: entries.map((_, i) => entries.length - i) };
  const values: number[] = [];
  for (const e of entries) {
    if (e.level === null) return { ok: false, error: { code: 'level_missing', line: e.line } };
    if (order === 'letter_a_best') {
      if (!LETTER.test(e.level)) return { ok: false, error: { code: 'level_not_letter', line: e.line } };
      const base = 26 - (e.level.toUpperCase().charCodeAt(0) - 65);
      const mod = e.level.endsWith('+') ? 0.3 : e.level.endsWith('-') ? -0.3 : 0;
      values.push(base + mod);
    } else {
      if (!NUMBER.test(e.level)) return { ok: false, error: { code: 'level_not_number', line: e.line } };
      const v = Number(e.level.replace(',', '.'));
      values.push(order === 'high_best' ? v : -v);
    }
  }
  return { ok: true, values };
}

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Indices sorted strongest first; equal strengths in random order. */
function byStrength(values: number[], rand: () => number): number[] {
  return shuffle(values.map((_, i) => i), rand).sort((x, y) => values[y] - values[x]);
}

export interface DrawInput {
  entries: RosterEntry[];
  order: LevelOrder;
  teams: number;
  slots: string[];
  method: TeamMethod;
  slotMethod: SlotMethod;
  seed: number;
}

export interface DrawnTeam {
  /** slot → player name. */
  players: Record<string, string>;
  /** slot → raw level (for the preview). */
  levels: Record<string, string | null>;
  /** Sum of strengths; only meaningful when the levels are numbers. */
  strength: number;
}

export type DrawError = StrengthError | { code: 'wrong_count'; need: number; got: number } | { code: 'duplicate_name'; line: number; name: string };

export type DrawResult = { ok: true; teams: DrawnTeam[] } | { ok: false; error: DrawError };

const spread = (totals: number[]) => {
  const mean = totals.reduce((a, b) => a + b, 0) / totals.length;
  return totals.reduce((a, b) => a + (b - mean) ** 2, 0);
};

/**
 * Split exactly teams × slots players into teams.
 *  - random: shuffle everyone, deal in order.
 *  - tiers: sort by strength, cut into tiers of `teams` players; each team gets one player of
 *    every tier, drawn at random inside the tier.
 *  - balanced: tiers, then swap players of the same tier between teams while that brings the
 *    team totals closer (every team still has one player per tier).
 * Slots: by_level puts the team's strongest player in the first slot (A), the next in B, and so on;
 * random shuffles the slots inside each team.
 */
export function drawTeams(input: DrawInput): DrawResult {
  const { entries, teams: n, slots, method, slotMethod } = input;
  const need = n * slots.length;
  if (entries.length !== need) return { ok: false, error: { code: 'wrong_count', need, got: entries.length } };
  const seen = new Map<string, number>();
  for (const e of entries) {
    const k = e.name.toLocaleLowerCase('vi');
    if (seen.has(k)) return { ok: false, error: { code: 'duplicate_name', line: e.line, name: e.name } };
    seen.set(k, e.line);
  }
  const st = strengths(entries, input.order);
  if (!st.ok) return st;
  const values = st.values;
  const rand = rng(input.seed);

  // members[team] = entry indices
  let members: number[][];
  if (method === 'random' || input.order === 'none') {
    const all = shuffle(entries.map((_, i) => i), rand);
    members = Array.from({ length: n }, (_, t) => all.slice(t * slots.length, (t + 1) * slots.length));
  } else {
    const sorted = byStrength(values, rand);
    const tiers = Array.from({ length: slots.length }, (_, k) => shuffle(sorted.slice(k * n, (k + 1) * n), rand));
    members = Array.from({ length: n }, (_, t) => tiers.map((tier) => tier[t]));
    if (method === 'balanced') {
      const total = (t: number) => members[t].reduce((a, i) => a + values[i], 0);
      for (let pass = 0; pass < 50; pass++) {
        let improved = false;
        const pairs: [number, number, number][] = [];
        for (let k = 0; k < slots.length; k++) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push([k, a, b]);
        for (const [k, a, b] of shuffle(pairs, rand)) {
          const before = spread(members.map((_, t) => total(t)));
          [members[a][k], members[b][k]] = [members[b][k], members[a][k]];
          if (spread(members.map((_, t) => total(t))) < before - 1e-9) improved = true;
          else [members[a][k], members[b][k]] = [members[b][k], members[a][k]];
        }
        if (!improved) break;
      }
    }
  }

  const out = members.map((ids) => {
    const ordered = slotMethod === 'by_level' && input.order !== 'none' ? ids.slice().sort((x, y) => values[y] - values[x] || x - y) : shuffle(ids, rand);
    const players: Record<string, string> = {};
    const levels: Record<string, string | null> = {};
    ordered.forEach((i, k) => {
      players[slots[k]] = entries[i].name;
      levels[slots[k]] = entries[i].level;
    });
    return { players, levels, strength: ids.reduce((a, i) => a + values[i], 0) };
  });
  return { ok: true, teams: shuffle(out, rand) };
}

/**
 * Put teams into groups of the given sizes.
 *  - random: shuffle and fill the groups in order.
 *  - balanced: strongest teams first, snaking across the groups (1→A, 2→B, 3→B, 4→A …), so every
 *    group gets one team of each strength band.
 * Returns team indices per group.
 */
export function drawGroups(strength: number[], sizes: number[], method: Exclude<GroupMethod, 'keep'>, seed: number): number[][] {
  const rand = rng(seed);
  const groups: number[][] = sizes.map(() => []);
  if (method === 'random') {
    const all = shuffle(strength.map((_, i) => i), rand);
    let at = 0;
    sizes.forEach((size, g) => {
      groups[g] = all.slice(at, at + size);
      at += size;
    });
    return groups;
  }
  const order = byStrength(strength, rand);
  let g = 0;
  let dir = 1;
  for (const team of order) {
    // skip full groups, keep snaking
    let guard = 0;
    while (groups[g].length >= sizes[g] && guard++ < sizes.length * 2) {
      g += dir;
      if (g === sizes.length || g < 0) {
        dir = -dir;
        g += dir;
      }
    }
    groups[g].push(team);
    g += dir;
    if (g === sizes.length || g < 0) {
      dir = -dir;
      g += dir;
    }
  }
  return groups;
}
