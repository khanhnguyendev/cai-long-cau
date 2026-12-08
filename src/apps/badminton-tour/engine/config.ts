/**
 * Tournament configuration: every rule of a tournament is data, validated here and
 * interpreted by the rest of the engine. Changing the next tournament = editing a config
 * (or a preset), never the code. Pure module: no I/O, no framework imports.
 */
import { z } from 'zod';

export const CONFIG_SCHEMA_VERSION = 1;

const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const id = z.string().regex(ID, 'id: a–z, 0–9, "-" or "_", max 40');
const label = z.string().trim().min(1).max(80);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour: #rrggbb');

/** How one match is scored. Reference: best-of-1, 25, win by 2, cap 30. */
export const scoringRuleSchema = z.object({
  /** Games per match: 1, 3, 5 … (odd). The match ends when one side wins a majority. */
  bestOf: z.number().int().min(1).max(7).refine((n) => n % 2 === 1, 'bestOf must be odd'),
  pointsToWin: z.number().int().min(1).max(99),
  winBy: z.number().int().min(1).max(10),
  /** First to this score wins even without the margin (29–29 → 30–29). null = no cap. */
  cap: z.number().int().min(1).max(199).nullable(),
  /** Players change ends when the leader reaches this score in the deciding game (badminton: 11 of 21). */
  changeEndsAt: z.number().int().min(1).max(99).nullable().default(null),
  /** Walkover: the winner is credited pointsToWin–0 per game needed (true), or games only (false). */
  walkoverCountsPoints: z.boolean().default(true),
});
export type ScoringRule = z.infer<typeof scoringRuleSchema>;

export const DISCIPLINES = ['MD', 'WD', 'XD', 'MS', 'WS'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export const tieMatchSchema = z.object({
  /** Short code shown everywhere, unique in the tie: "AB", "DE", "XD1". */
  code: z.string().regex(/^[A-Za-z0-9]{1,6}$/),
  discipline: z.enum(DISCIPLINES),
  /** Which slots of each team play: fixed slots, or chosen by the captain when the tie starts. */
  lineup: z.union([z.object({ slots: z.array(z.string()).min(1).max(2) }), z.object({ pick: z.literal('captain'), players: z.number().int().min(1).max(2) })]),
  /** Key into config.scoring. */
  scoring: id,
});
export type TieMatchFormat = z.infer<typeof tieMatchSchema>;

export const tieFormatSchema = z.object({
  /** Played in this order. A tie of one match = an individual event. */
  matches: z.array(tieMatchSchema).min(1).max(9),
  /** majority: the side that wins more matches wins the tie. total_points: more rally points wins. */
  decide: z.enum(['majority', 'total_points']).default('majority'),
  /** Keep playing the remaining matches after the tie is decided (they still count in the standings). */
  playDeadRubbers: z.boolean().default(true),
});
export type TieFormat = z.infer<typeof tieFormatSchema>;

export const CRITERIA = ['points', 'ties_won', 'head_to_head', 'matches_won', 'match_diff', 'game_diff', 'point_diff', 'points_scored', 'manual'] as const;
export type Criterion = (typeof CRITERIA)[number];

export const rankingSchema = z.object({
  /** Ranking points per tie result. */
  points: z.object({ win: z.number().int().min(0), draw: z.number().int().min(0), loss: z.number().int().min(0) }),
  /** Applied in order; a criterion that splits a level group restarts from the top inside each sub-group. */
  order: z.array(z.enum(CRITERIA)).min(1),
  /** two_only: head-to-head only separates exactly 2 level teams (BWF). mini_league: ties among the level teams. */
  headToHead: z.enum(['two_only', 'mini_league']).default('two_only'),
});
export type RankingRules = z.infer<typeof rankingSchema>;

/** Where a team in a later stage comes from. */
export const sourceSchema = z.union([
  z.object({ team: id }),
  z.object({ stage: id, rank: z.number().int().min(1), group: id.optional() }),
  z.object({ winnerOf: z.string().min(1) }),
  z.object({ loserOf: z.string().min(1) }),
]);
export type Source = z.infer<typeof sourceSchema>;

const pairing = z.tuple([id, id]);
const manualRounds = z.object({ rounds: z.array(z.array(z.union([pairing, z.object({ home: id, away: id, court: id.optional() })])).min(1)).min(1) });

const stageBase = { id, name: label, tieFormat: id };

export const roundRobinStageSchema = z.object({
  ...stageBase,
  type: z.literal('round_robin'),
  /** Team ids, or "all". */
  teams: z.union([z.literal('all'), z.array(id).min(2)]).default('all'),
  /** 1 = single, 2 = double round robin. */
  legs: z.number().int().min(1).max(2).default(1),
  /** "circle" generates rounds (byes for odd counts); or list the rounds by hand. */
  schedule: z.union([z.literal('circle'), manualRounds]).default('circle'),
});

export const groupsStageSchema = z.object({
  ...stageBase,
  type: z.literal('groups'),
  groups: z.array(z.object({ id, name: label, teams: z.array(id).min(2) })).min(1),
  legs: z.number().int().min(1).max(2).default(1),
});

export const knockoutStageSchema = z.object({
  ...stageBase,
  type: z.literal('knockout'),
  /** Bracket positions, top to bottom: 1v2, 3v4 … in the first round. Count must be a power of 2. */
  entrants: z.array(sourceSchema).min(2),
  thirdPlace: z.boolean().default(false),
});

export const placementStageSchema = z.object({
  ...stageBase,
  type: z.literal('placement'),
  /** Each pair is one tie; the winner takes the first place in `places`, the loser the second. */
  pairs: z
    .array(
      z.object({
        id,
        name: label,
        home: sourceSchema,
        away: sourceSchema,
        places: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
      }),
    )
    .min(1),
});

export const stageSchema = z.discriminatedUnion('type', [roundRobinStageSchema, groupsStageSchema, knockoutStageSchema, placementStageSchema]);
export type StageConfig = z.infer<typeof stageSchema>;
export type RoundRobinStage = z.infer<typeof roundRobinStageSchema>;
export type GroupsStage = z.infer<typeof groupsStageSchema>;
export type KnockoutStage = z.infer<typeof knockoutStageSchema>;
export type PlacementStage = z.infer<typeof placementStageSchema>;

export const teamSchema = z.object({
  id,
  name: label,
  /** Player name per slot label ({ A: "…", B: "…" }). */
  players: z.record(z.string(), z.string().trim().min(1).max(60)),
});
export type Team = z.infer<typeof teamSchema>;

export const configSchema = z
  .object({
    schemaVersion: z.literal(CONFIG_SCHEMA_VERSION),
    meta: z.object({
      name: z.string().trim().min(1).max(120),
      tagline: z.string().max(160).default(''),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date: YYYY-MM-DD'),
      venue: z.string().max(160).default(''),
      referees: z.array(z.string().trim().min(1).max(60)).default([]),
      courts: z.array(z.object({ id, name: label })).min(1),
      branding: z
        .object({
          primary: color.default('#0b2a5b'),
          accent: color.default('#e8a922'),
          background: z.string().url().nullable().default(null),
          logo: z.string().url().nullable().default(null),
        })
        .prefault({}),
    }),
    /** Player slots per team, e.g. A–E. */
    slots: z.array(z.string().regex(/^[A-Za-z0-9]{1,3}$/)).min(1).max(12),
    teams: z.array(teamSchema).min(2).max(64),
    scoring: z.record(id, scoringRuleSchema),
    tieFormats: z.record(id, tieFormatSchema),
    ranking: rankingSchema,
    stages: z.array(stageSchema).min(1).max(8),
  })
  .superRefine((c, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
    const dup = <T,>(xs: T[]) => xs.find((x, i) => xs.indexOf(x) !== i);

    const teamIds = c.teams.map((t) => t.id);
    if (dup(teamIds)) issue(['teams'], `duplicate team id "${dup(teamIds)}"`);
    if (dup(c.slots)) issue(['slots'], `duplicate slot "${dup(c.slots)}"`);
    const courtIds = c.meta.courts.map((x) => x.id);
    if (dup(courtIds)) issue(['meta', 'courts'], `duplicate court id "${dup(courtIds)}"`);
    const stageIds = c.stages.map((s) => s.id);
    if (dup(stageIds)) issue(['stages'], `duplicate stage id "${dup(stageIds)}"`);

    for (const [k, r] of Object.entries(c.scoring)) {
      if (r.cap !== null && r.cap < r.pointsToWin) issue(['scoring', k, 'cap'], 'cap must be ≥ pointsToWin');
    }
    const usedSlots = new Set<string>();
    for (const [k, f] of Object.entries(c.tieFormats)) {
      const codes = f.matches.map((m) => m.code);
      if (dup(codes)) issue(['tieFormats', k, 'matches'], `duplicate match code "${dup(codes)}"`);
      f.matches.forEach((m, i) => {
        if (!c.scoring[m.scoring]) issue(['tieFormats', k, 'matches', i, 'scoring'], `unknown scoring "${m.scoring}"`);
        if ('slots' in m.lineup) {
          for (const s of m.lineup.slots) {
            if (!c.slots.includes(s)) issue(['tieFormats', k, 'matches', i, 'lineup'], `unknown slot "${s}"`);
            usedSlots.add(s);
          }
          const doubles = m.discipline.endsWith('D');
          if (m.lineup.slots.length !== (doubles ? 2 : 1)) issue(['tieFormats', k, 'matches', i, 'lineup'], `${m.discipline} needs ${doubles ? 2 : 1} slot(s)`);
        }
      });
    }
    c.teams.forEach((t, i) => {
      for (const s of usedSlots) if (!t.players[s]) issue(['teams', i, 'players', s], `team "${t.id}" has no player in slot ${s}`);
      for (const s of Object.keys(t.players)) if (!c.slots.includes(s)) issue(['teams', i, 'players', s], `unknown slot "${s}"`);
    });

    const seen = new Map<string, StageConfig>();
    c.stages.forEach((s, si) => {
      const at = (...p: (string | number)[]) => ['stages', si, ...p];
      if (!c.tieFormats[s.tieFormat]) issue(at('tieFormat'), `unknown tie format "${s.tieFormat}"`);
      const checkTeam = (tid: string, ...p: (string | number)[]) => {
        if (!teamIds.includes(tid)) issue(at(...p), `unknown team "${tid}"`);
      };
      const checkSource = (src: Source, ...p: (string | number)[]) => {
        if ('team' in src) return checkTeam(src.team, ...p);
        if ('stage' in src) {
          const from = seen.get(src.stage);
          if (!from) return issue(at(...p), `stage "${src.stage}" must come earlier`);
          if (from.type === 'knockout' || from.type === 'placement') return issue(at(...p), `ranks come from a round_robin or groups stage`);
          if (from.type === 'groups') {
            const g = from.groups.find((x) => x.id === src.group);
            if (!g) return issue(at(...p), `group "${src.group ?? ''}" not found in "${src.stage}"`);
            if (src.rank > g.teams.length) issue(at(...p), `group "${g.id}" has only ${g.teams.length} teams`);
          } else {
            const n = from.teams === 'all' ? c.teams.length : from.teams.length;
            if (src.rank > n) issue(at(...p), `stage "${src.stage}" has only ${n} teams`);
          }
        }
      };
      if (s.type === 'round_robin') {
        const ts = s.teams === 'all' ? teamIds : s.teams;
        if (s.teams !== 'all') s.teams.forEach((t, i) => checkTeam(t, 'teams', i));
        if (s.schedule !== 'circle') {
          const pairs = new Set<string>();
          s.schedule.rounds.forEach((round, ri) => {
            const inRound = new Set<string>();
            round.forEach((p, pi) => {
              const [h, a] = Array.isArray(p) ? p : [p.home, p.away];
              for (const t of [h, a]) {
                if (!ts.includes(t)) issue(at('schedule', 'rounds', ri, pi), `team "${t}" is not in this stage`);
                if (inRound.has(t)) issue(at('schedule', 'rounds', ri, pi), `team "${t}" plays twice in round ${ri + 1}`);
                inRound.add(t);
              }
              if (h === a) issue(at('schedule', 'rounds', ri, pi), 'a team cannot play itself');
              if (!Array.isArray(p) && p.court && !courtIds.includes(p.court)) issue(at('schedule', 'rounds', ri, pi, 'court'), `unknown court "${p.court}"`);
              pairs.add([h, a].sort().join('|'));
            });
          });
          const expected = (ts.length * (ts.length - 1)) / 2;
          if (s.legs === 1 && pairs.size !== expected) issue(at('schedule'), `manual rounds cover ${pairs.size} of ${expected} pairings`);
        }
      } else if (s.type === 'groups') {
        const all = s.groups.flatMap((g) => g.teams);
        if (dup(all)) issue(at('groups'), `team "${dup(all)}" is in two groups`);
        s.groups.forEach((g, gi) => g.teams.forEach((t, ti) => checkTeam(t, 'groups', gi, 'teams', ti)));
      } else if (s.type === 'knockout') {
        const n = s.entrants.length;
        if ((n & (n - 1)) !== 0) issue(at('entrants'), `knockout needs 2, 4, 8 … entrants (got ${n})`);
        s.entrants.forEach((src, i) => checkSource(src, 'entrants', i));
      } else if (s.type === 'placement') {
        s.pairs.forEach((p, i) => {
          checkSource(p.home, 'pairs', i, 'home');
          checkSource(p.away, 'pairs', i, 'away');
        });
        const pids = s.pairs.map((p) => p.id);
        if (dup(pids)) issue(at('pairs'), `duplicate pair id "${dup(pids)}"`);
      }
      seen.set(s.id, s);
    });
  });

export type TournamentConfig = z.infer<typeof configSchema>;
/** What a config editor sends before defaults are filled in. */
export type TournamentConfigInput = z.input<typeof configSchema>;

export interface ConfigIssue {
  path: string;
  message: string;
}

export type ParseResult = { ok: true; config: TournamentConfig } | { ok: false; issues: ConfigIssue[] };

/** Validate a config. Errors come back as readable "path: message" pairs, in Vietnamese or English. */
export function parseConfig(input: unknown, lang: 'vi' | 'en' = 'vi'): ParseResult {
  const locale = lang === 'vi' ? z.locales.vi() : z.locales.en();
  const r = configSchema.safeParse(input, { error: locale.localeError });
  if (r.success) return { ok: true, config: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({ path: i.path.map(String).join('.') || '(root)', message: i.message })),
  };
}

/** Throwing variant for presets and tests. */
export function mustParseConfig(input: unknown): TournamentConfig {
  const r = parseConfig(input, 'en');
  if (!r.ok) throw new Error('Invalid config:\n' + r.issues.map((i) => `  ${i.path}: ${i.message}`).join('\n'));
  return r.config;
}
