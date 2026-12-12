/**
 * Random team and group draw from a pasted player list with levels. The admin answers two
 * questions first, because the same list means different things in different groups:
 *   1. how the levels are ordered (a bigger number is better, a smaller one, A is best, the
 *      list is already sorted, or no levels at all);
 *   2. how to split (balanced totals, one player from each level tier per team, or fully random),
 *      plus where players go in the slots and how teams are drawn into groups.
 * An optional gender column ("nam" / "nữ") splits men and women when the tournament has men's
 * and women's slots (read from the disciplines each slot plays).
 * Pure module: no I/O. Every draw takes a seed, so "draw again" is a new seed and a draw can be
 * reproduced in tests.
 */

export type LevelOrder = 'high_best' | 'low_best' | 'letter_a_best' | 'list_order' | 'none';
export type TeamMethod = 'balanced' | 'tiers' | 'random';
export type SlotMethod = 'by_level' | 'random';
export type GroupMethod = 'balanced' | 'random' | 'keep';

export type Gender = 'M' | 'F';

export interface RosterEntry {
  name: string;
  /** Raw level as typed, or null when the line had none. */
  level: string | null;
  /** From an optional "nam" / "nữ" column. */
  gender?: Gender | null;
  /** 1-based line in the pasted text, for messages. */
  line: number;
}

/** What the levels in a list look like, to suggest (never pick) an answer to question 1. */
export type LevelKind = 'number' | 'letter' | 'mixed' | 'none';

const SEP = /\s*(?:\t|,|;|\||\s-\s)\s*/;
const NUMBER = /^[+-]?\d+(?:[.,]\d+)?$/;
const LETTER = /^[A-Za-z][+-]?$/;
const MALE = /^(nam|male|man|men|boy|trai|♂)$/i;
const FEMALE = /^(nữ|nu|female|woman|women|girl|gái|gai|♀)$/i;
const genderOf = (s: string): Gender | null => (MALE.test(s) ? 'M' : FEMALE.test(s.normalize('NFC')) ? 'F' : null);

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
    // the gender column may sit before or after the level: "Lan, 3, nữ" or "Lan, nữ, 3"
    let gender: Gender | null = null;
    for (const at of [parts.length - 1, parts.length - 2]) {
      if (at >= 1 && gender === null && genderOf(parts[at])) {
        gender = genderOf(parts[at]);
        parts.splice(at, 1);
      }
    }
    if (parts.length >= 2) {
      const level = parts[parts.length - 1];
      out.push({ name: parts.slice(0, -1).join(' ').trim(), level, gender, line: i + 1 });
      return;
    }
    const rest = parts[0] ?? s;
    const m = /^(.*\S)\s+([+-]?\d+(?:[.,]\d+)?)$/.exec(rest);
    if (m) out.push({ name: m[1], level: m[2], gender, line: i + 1 });
    else out.push({ name: rest, level: null, gender, line: i + 1 });
  });
  return out;
}

/**
 * Which gender each slot is for, from the disciplines it plays in every tie format: men's
 * singles/doubles → M, women's → F, only mixed doubles (or a captain's pick) → null.
 */
export function slotGenders(slots: string[], tieFormats: Record<string, { matches: { discipline: string; lineup: { slots: string[] } | { pick: 'captain'; players: number } }[] }>): Record<string, Gender | null> {
  const out: Record<string, Gender | null> = Object.fromEntries(slots.map((x) => [x, null]));
  for (const f of Object.values(tieFormats))
    for (const m of f.matches) {
      if (!('slots' in m.lineup)) continue;
      const g: Gender | null = m.discipline === 'MS' || m.discipline === 'MD' ? 'M' : m.discipline === 'WS' || m.discipline === 'WD' ? 'F' : null;
      if (g) for (const x of m.lineup.slots) out[x] = g;
    }
  return out;
}

/** Men's and women's slots both exist: only then does a gender column change the draw. */
export const splitsByGender = (g: Record<string, Gender | null>) => Object.values(g).includes('M') && Object.values(g).includes('F');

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
  /** Slot genders (see slotGenders). Given → men fill men's slots and women fill women's slots. */
  slotGender?: Record<string, Gender | null>;
}

export interface DrawnTeam {
  /** slot → player name. */
  players: Record<string, string>;
  /** slot → raw level (for the preview). */
  levels: Record<string, string | null>;
  /** Sum of strengths; only meaningful when the levels are numbers. */
  strength: number;
}

export type DrawError =
  | StrengthError
  | { code: 'wrong_count'; need: number; got: number }
  | { code: 'duplicate_name'; line: number; name: string }
  | { code: 'gender_missing'; line: number }
  | { code: 'gender_count_M' | 'gender_count_F'; need: number; got: number };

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
  const { entries, teams: n, slots, method } = input;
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
  const all = entries.map((_, i) => i);

  if (!input.slotGender || !splitsByGender(input.slotGender)) {
    return { ok: true, teams: shuffle(drawPool(all, slots, values, input, rand), rand) };
  }

  // Men's slots from the men, women's slots from the women; slots for anyone (mixed only) take
  // the players left over once those are filled.
  const g = input.slotGender;
  const missing = entries.find((e) => !e.gender);
  if (missing) return { ok: false, error: { code: 'gender_missing', line: missing.line } };
  const pools: { slots: string[]; ids: number[] }[] = [];
  const spare: number[] = [];
  for (const sex of ['M', 'F'] as const) {
    const sl = slots.filter((x) => g[x] === sex);
    const ids = shuffle(all.filter((i) => entries[i].gender === sex), rand);
    if (ids.length < n * sl.length) return { ok: false, error: { code: sex === 'M' ? 'gender_count_M' : 'gender_count_F', need: n * sl.length, got: ids.length } };
    // keep the strongest for the gendered slots; the rest may play a mixed-only slot
    const kept = ids.sort((x, y) => values[y] - values[x]).slice(0, n * sl.length);
    spare.push(...ids.filter((i) => !kept.includes(i)));
    pools.push({ slots: sl, ids: kept });
  }
  const free = slots.filter((x) => g[x] === null);
  if (free.length) pools.push({ slots: free, ids: spare });

  // Draw each pool, then pair the pools' teams strongest with weakest to even out the totals.
  let teams = drawPool(pools[0].ids, pools[0].slots, values, input, rand);
  for (const pool of pools.slice(1)) {
    const next = drawPool(pool.ids, pool.slots, values, input, rand).sort((a, b) => a.strength - b.strength);
    const mine = method === 'random' ? shuffle(teams, rand) : [...teams].sort((a, b) => b.strength - a.strength);
    teams = mine.map((t, k) => ({
      players: { ...t.players, ...next[k].players },
      levels: { ...t.levels, ...next[k].levels },
      strength: t.strength + next[k].strength,
    }));
  }
  // slot order of the config
  teams = teams.map((t) => ({
    players: Object.fromEntries(slots.map((x) => [x, t.players[x]])),
    levels: Object.fromEntries(slots.map((x) => [x, t.levels[x]])),
    strength: t.strength,
  }));
  return { ok: true, teams: shuffle(teams, rand) };
}

/** One pool of players into n teams over the given slots (see drawTeams). */
function drawPool(pool: number[], slots: string[], values: number[], input: DrawInput, rand: () => number): DrawnTeam[] {
  const { entries, teams: n, method, slotMethod } = input;

  // members[team] = entry indices
  let members: number[][];
  if (method === 'random' || input.order === 'none') {
    const all = shuffle(pool, rand);
    members = Array.from({ length: n }, (_, t) => all.slice(t * slots.length, (t + 1) * slots.length));
  } else {
    const sorted = shuffle(pool, rand).sort((x, y) => values[y] - values[x]);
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
  return out;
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
