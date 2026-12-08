/**
 * The tournament = fold(config, events). Scores are append-only events; nothing derived is
 * ever stored. `derive` rebuilds fixtures, matches, ties, standings, the bracket and the
 * podium from the latest config and the event log, so a config change (regenerate) applies
 * the new rules to every existing result and reports results whose match no longer exists.
 */
import { z } from 'zod';
import { configSchema, type ScoringRule, type Source, type TieFormat, type TournamentConfig, type Discipline } from './config';
import { buildSkeleton, matchId, tieOfMatch, type RoundSlot, type Skeleton, type TieSlot } from './schedule';
import { computeMatch, emptyRecord, gamePoint, other, validateResult, type EndedBy, type GameScore, type MatchRecord, type MatchStatus, type Side } from './scoring';
import { computeTie, type TieStatus } from './tie';
import { computeStandings, type FinishedTie, type RankStep, type StandingRow } from './standings';

// ---------------------------------------------------------------- events
const side = z.enum(['home', 'away']);
const game = z.object({ home: z.number().int().min(0).max(199), away: z.number().int().min(0).max(199) });

/** Every change to a tournament is one of these, appended to the log in order. */
export const eventSchema = z.discriminatedUnion('type', [
  /** First event creates the tournament; later ones are a regenerate (needs regenerate: true once play started). */
  z.object({ type: z.literal('config_set'), config: z.unknown(), regenerate: z.boolean().optional() }),
  z.object({ type: z.literal('match_started'), matchId: z.string(), firstServer: side.optional() }),
  z.object({ type: z.literal('point'), matchId: z.string(), side }),
  z.object({ type: z.literal('undo'), matchId: z.string() }),
  /**
   * The referee's "−": take back the latest point one side scored in the game being played, or in
   * the game that just ended while the next one is still 0–0 (which reopens it).
   */
  z.object({ type: z.literal('point_removed'), matchId: z.string(), side }),
  /** Quick entry of final scores, or a correction (replaces the points). */
  z.object({ type: z.literal('match_result_set'), matchId: z.string(), games: z.array(game).min(1).max(7), reason: z.string().max(200).optional() }),
  z.object({ type: z.literal('walkover'), matchId: z.string(), winner: side, reason: z.string().max(200).optional() }),
  z.object({ type: z.literal('retire'), matchId: z.string(), side, reason: z.string().max(200).optional() }),
  /** Clear a match completely (points and result). Needs a reason. */
  z.object({ type: z.literal('match_reset'), matchId: z.string(), reason: z.string().min(1).max(200) }),
  /** Captain picks for a match whose lineup is chosen at tie time. */
  z.object({ type: z.literal('lineup_set'), matchId: z.string(), side, slots: z.array(z.string()).min(1).max(2) }),
  /** Manual order (coin toss, organizer) for teams no criterion could separate. */
  z.object({ type: z.literal('rank_decided'), stageId: z.string(), groupId: z.string().nullable().optional(), order: z.array(z.string()).min(2) }),
  z.object({ type: z.literal('tournament_finished') }),
  z.object({ type: z.literal('tournament_reopened') }),
]);
export type TourEvent = z.infer<typeof eventSchema>;
export type EventType = TourEvent['type'];

/** Events that record play; the config locks after the first one. */
const PLAY_EVENTS: EventType[] = ['match_started', 'point', 'match_result_set', 'walkover', 'retire', 'lineup_set'];

export interface Log {
  config: TournamentConfig | null;
  records: Map<string, MatchRecord>;
  lineups: Map<string, string[]>; // `${matchId}|${side}` → slots
  manualRanks: Map<string, string[]>; // `${stageId}|${groupId ?? ''}` → team order
  played: boolean;
  finished: boolean;
}

export const emptyLog = (): Log => ({ config: null, records: new Map(), lineups: new Map(), manualRanks: new Map(), played: false, finished: false });

/** Fold one already-accepted event into the log. Never throws: invalid configs are skipped. */
export function applyEvent(log: Log, ev: TourEvent): Log {
  const rec = (id: string) => {
    let r = log.records.get(id);
    if (!r) log.records.set(id, (r = emptyRecord()));
    return r;
  };
  switch (ev.type) {
    case 'config_set': {
      const r = configSchema.safeParse(ev.config);
      if (r.success) log.config = r.data;
      break;
    }
    case 'match_started': {
      const r = rec(ev.matchId);
      r.started = true;
      if (ev.firstServer) r.firstServer = ev.firstServer;
      break;
    }
    case 'point':
      rec(ev.matchId).points.push(ev.side);
      break;
    case 'point_removed': {
      const pts = rec(ev.matchId).points;
      const i = pts.lastIndexOf(ev.side);
      if (i >= 0) pts.splice(i, 1);
      break;
    }
    case 'undo': {
      const r = rec(ev.matchId);
      if (r.retired) r.retired = null;
      else r.points.pop();
      break;
    }
    case 'match_result_set': {
      const r = rec(ev.matchId);
      r.result = ev.games.map((g) => ({ ...g }));
      r.walkover = null;
      r.retired = null;
      break;
    }
    case 'walkover': {
      const r = rec(ev.matchId);
      r.walkover = ev.winner;
      r.result = null;
      r.retired = null;
      break;
    }
    case 'retire': {
      const r = rec(ev.matchId);
      r.retired = { side: ev.side, atPoint: r.points.length };
      break;
    }
    case 'match_reset':
      log.records.set(ev.matchId, emptyRecord());
      break;
    case 'lineup_set':
      log.lineups.set(`${ev.matchId}|${ev.side}`, ev.slots);
      break;
    case 'rank_decided':
      log.manualRanks.set(`${ev.stageId}|${ev.groupId ?? ''}`, ev.order);
      break;
    case 'tournament_finished':
      log.finished = true;
      break;
    case 'tournament_reopened':
      log.finished = false;
      break;
  }
  if (PLAY_EVENTS.includes(ev.type)) log.played = true;
  return log;
}

export function foldEvents(events: TourEvent[]): Log {
  return events.reduce(applyEvent, emptyLog());
}

// ---------------------------------------------------------------- derived state (plain JSON)
export interface PlayerSide {
  team: string;
  players: string[];
}

export interface MatchView {
  id: string;
  tieId: string;
  code: string;
  discipline: Discipline;
  rule: ScoringRule;
  court: string | null;
  home: PlayerSide | null;
  away: PlayerSide | null;
  status: MatchStatus | 'skipped';
  games: GameScore[];
  gamesWon: GameScore;
  winner: Side | null;
  endedBy: EndedBy | null;
  server: Side | null;
  changeEnds: boolean;
  gamePoint: { home: boolean; away: boolean };
  /** Lineup still to be picked by the captains. */
  needsLineup: boolean;
  canUndo: boolean;
  /** Whether "−" can take a point back from each side (see point_removed). */
  canRemove: { home: boolean; away: boolean };
}

export interface TieView {
  id: string;
  stageId: string;
  groupId: string | null;
  round: number;
  order: number;
  court: string | null;
  label: string | null;
  places: [number, number] | null;
  home: string | null;
  away: string | null;
  homeSource: Source;
  awaySource: Source;
  matchIds: string[];
  status: TieStatus;
  score: GameScore;
  points: GameScore;
  decided: Side | 'draw' | null;
  winner: Side | 'draw' | null;
}

export interface TableView {
  groupId: string | null;
  name: string | null;
  rows: StandingRow[];
  steps: RankStep[];
  unresolved: string[][];
  provisional: boolean;
}

export interface StageView {
  id: string;
  type: TournamentConfig['stages'][number]['type'];
  name: string;
  complete: boolean;
  started: boolean;
  rounds: RoundSlot[];
  tables: TableView[];
}

export interface CourtView {
  id: string;
  name: string;
  live: string[];
  next: string | null;
}

export interface TournamentState {
  config: TournamentConfig;
  status: 'setup' | 'live' | 'finished';
  locked: boolean;
  stages: StageView[];
  ties: Record<string, TieView>;
  matches: Record<string, MatchView>;
  /** Play order of all ties. */
  order: string[];
  courts: CourtView[];
  podium: { place: number; team: string }[];
  /** Match ids with recorded play that no longer exist in the schedule (after a regenerate). */
  orphans: string[];
  /** Matches being played right now, in play order. */
  live: string[];
}

const groupKey = (stageId: string, groupId: string | null) => `${stageId}|${groupId ?? ''}`;

export function derive(log: Log): TournamentState | null {
  const c = log.config;
  if (!c) return null;
  const sk: Skeleton = buildSkeleton(c);
  const teams = new Map(c.teams.map((t) => [t.id, t]));
  const ties: Record<string, TieView> = {};
  const matches: Record<string, MatchView> = {};
  const stageViews: StageView[] = [];
  const tablesByStage = new Map<string, TableView[]>();

  const resolve = (src: Source): string | null => {
    if ('team' in src) return src.team;
    if ('winnerOf' in src || 'loserOf' in src) {
      const t = ties[('winnerOf' in src ? src.winnerOf : src.loserOf) as string];
      if (!t || t.status !== 'done' || !t.winner || t.winner === 'draw') return null;
      const w = t.winner;
      return 'winnerOf' in src ? t[w] : t[other(w)];
    }
    const tables = tablesByStage.get(src.stage);
    const st = stageViews.find((s) => s.id === src.stage);
    if (!tables || !st?.complete) return null;
    const table = tables.find((x) => x.groupId === (src.group ?? null)) ?? (src.group ? undefined : tables[0]);
    if (!table) return null;
    const row = table.rows[src.rank - 1];
    if (!row) return null;
    if (table.unresolved.some((g) => g.length > 1 && g.includes(row.team))) return null;
    return row.team;
  };

  for (const { stage, rounds } of sk.stages) {
    const format: TieFormat = c.tieFormats[stage.tieFormat];
    const tieIds = rounds.flatMap((r) => r.tieIds);
    for (const tid of tieIds) {
      const slot: TieSlot = sk.ties.get(tid)!;
      const home = resolve(slot.home);
      const away = resolve(slot.away);
      const known = home !== null && away !== null;
      const mids = format.matches.map((m) => matchId(tid, m.code));
      const outcomes = format.matches.map((m, i) => {
        const rule = c.scoring[m.scoring];
        const rec = log.records.get(mids[i]) ?? emptyRecord();
        return { m, rule, rec, out: computeMatch(rec, rule) };
      });
      const tie = computeTie(format, known ? outcomes.map((o) => o.out) : null);
      outcomes.forEach(({ m, rule, rec, out }, i) => {
        const playersOf = (team: string | null, s: Side): PlayerSide | null => {
          if (!team) return null;
          const t = teams.get(team)!;
          const slots = 'slots' in m.lineup ? m.lineup.slots : log.lineups.get(`${mids[i]}|${s}`);
          return { team, players: slots ? slots.map((x) => t.players[x] ?? x) : [] };
        };
        const cur = out.games[out.games.length - 1] ?? { home: 0, away: 0 };
        matches[mids[i]] = {
          id: mids[i],
          tieId: tid,
          code: m.code,
          discipline: m.discipline,
          rule,
          court: slot.court,
          home: playersOf(home, 'home'),
          away: playersOf(away, 'away'),
          status: tie.played[i] ? out.status : 'skipped',
          games: out.games,
          gamesWon: out.gamesWon,
          winner: out.winner,
          endedBy: out.endedBy,
          server: out.server,
          changeEnds: out.changeEnds,
          gamePoint: out.status === 'live' ? gamePoint(cur, rule) : { home: false, away: false },
          needsLineup: 'pick' in m.lineup && (!log.lineups.has(`${mids[i]}|home`) || !log.lineups.has(`${mids[i]}|away`)),
          canUndo: !rec.result && !rec.walkover && (rec.points.length > 0 || rec.retired !== null),
          canRemove:
            tie.played[i] && !rec.result && !rec.walkover && !rec.retired && out.endedBy !== 'walkover' && out.games.length > 0
              ? removable(out.games)
              : { home: false, away: false },
        };
      });
      ties[tid] = {
        id: tid,
        stageId: stage.id,
        groupId: slot.groupId,
        round: slot.round,
        order: slot.order,
        court: slot.court,
        label: slot.label,
        places: slot.places,
        home,
        away,
        homeSource: slot.home,
        awaySource: slot.away,
        matchIds: mids,
        status: tie.status,
        score: tie.matches,
        points: tie.points,
        decided: tie.decided,
        winner: tie.winner,
      };
    }

    const complete = tieIds.length > 0 && tieIds.every((t) => ties[t].status === 'done');
    const started = tieIds.some((t) => ties[t].status === 'live' || ties[t].status === 'done');
    const tables: TableView[] = [];
    const finished = (ids: string[]): FinishedTie[] =>
      ids
        .map((t) => ties[t])
        .filter((t) => t.status === 'done' && t.home && t.away && t.winner)
        .map((t) => ({ home: t.home!, away: t.away!, winner: t.winner!, matches: t.score, games: sumGames(t, matches), points: t.points }));
    if (stage.type === 'round_robin') {
      const ts = stage.teams === 'all' ? c.teams.map((t) => t.id) : stage.teams;
      const s = computeStandings(ts, finished(tieIds), c.ranking, log.manualRanks.get(groupKey(stage.id, null)) ?? null);
      tables.push({ groupId: null, name: null, ...s, provisional: !complete });
    } else if (stage.type === 'groups') {
      for (const g of stage.groups) {
        const gids = tieIds.filter((t) => ties[t].groupId === g.id);
        const s = computeStandings(g.teams, finished(gids), c.ranking, log.manualRanks.get(groupKey(stage.id, g.id)) ?? null);
        tables.push({ groupId: g.id, name: g.name, ...s, provisional: !gids.every((t) => ties[t].status === 'done') });
      }
    }
    tablesByStage.set(stage.id, tables);
    stageViews.push({ id: stage.id, type: stage.type, name: stage.name, complete, started, rounds, tables });
  }

  // podium from ties that award places
  const podium: { place: number; team: string }[] = [];
  for (const t of Object.values(ties)) {
    if (!t.places || t.status !== 'done' || !t.winner || t.winner === 'draw') continue;
    podium.push({ place: t.places[0], team: t[t.winner]! }, { place: t.places[1], team: t[other(t.winner)]! });
  }
  podium.sort((a, b) => a.place - b.place);

  const order = sk.order;
  const allMatchIds = order.flatMap((t) => ties[t].matchIds);
  const live = allMatchIds.filter((m) => matches[m].status === 'live');
  const courts: CourtView[] = c.meta.courts.map((ct) => {
    const onCourt = allMatchIds.filter((m) => matches[m].court === ct.id);
    const next = onCourt.find((m) => {
      const x = matches[m];
      return x.status === 'scheduled' && x.home && x.away;
    });
    return { id: ct.id, name: ct.name, live: onCourt.filter((m) => matches[m].status === 'live'), next: next ?? null };
  });

  const orphans = [...log.records.entries()]
    .filter(([id, r]) => !matches[id] && (r.points.length || r.result || r.walkover || r.started))
    .map(([id]) => id);

  return {
    config: c,
    status: log.finished ? 'finished' : log.played ? 'live' : 'setup',
    locked: log.played,
    stages: stageViews,
    ties,
    matches,
    order,
    courts,
    podium,
    orphans,
    live,
  };
}

function sumGames(t: TieView, matches: Record<string, MatchView>): GameScore {
  return t.matchIds.reduce((s, m) => ({ home: s.home + matches[m].gamesWon.home, away: s.away + matches[m].gamesWon.away }), { home: 0, away: 0 });
}

/** The game "−" works on: the current one, or the one just finished while the next is still 0–0. */
function removable(games: GameScore[]): { home: boolean; away: boolean } {
  const cur = games[games.length - 1];
  const g = cur.home + cur.away === 0 && games.length > 1 ? games[games.length - 2] : cur;
  return { home: g.home > 0, away: g.away > 0 };
}

export const allTiesDone = (s: TournamentState) => s.order.length > 0 && s.order.every((t) => s.ties[t].status === 'done');

// ---------------------------------------------------------------- validation of a new event
export type Role = 'admin' | 'referee';

/** Error code (translated by the UI) or null when the event may be appended. */
export function validateEvent(log: Log, state: TournamentState | null, ev: TourEvent, role: Role): string | null {
  if (ev.type === 'config_set') {
    if (role !== 'admin') return 'forbidden';
    if (!configSchema.safeParse(ev.config).success) return 'config_invalid';
    if (log.played && !ev.regenerate) return 'config_locked';
    return null;
  }
  if (!state) return 'no_config';
  if (ev.type === 'tournament_finished') return role !== 'admin' ? 'forbidden' : log.finished ? 'already_finished' : null;
  if (ev.type === 'tournament_reopened') return role !== 'admin' ? 'forbidden' : !log.finished ? 'not_finished' : null;
  if (log.finished) return 'tournament_finished';

  if (ev.type === 'rank_decided') {
    if (role !== 'admin') return 'forbidden';
    const st = state.stages.find((s) => s.id === ev.stageId);
    const table = st?.tables.find((t) => t.groupId === (ev.groupId ?? null));
    if (!st || !table) return 'unknown_stage';
    const ids = new Set(table.rows.map((r) => r.team));
    if (!ev.order.every((t) => ids.has(t)) || new Set(ev.order).size !== ev.order.length) return 'unknown_team';
    return null;
  }

  const m = state.matches[ev.matchId];
  if (!m) return 'unknown_match';
  if (!m.home || !m.away) return 'teams_not_known';
  const rec = log.records.get(ev.matchId) ?? emptyRecord();
  const adminOnly = ['match_result_set', 'match_reset', 'lineup_set'] as EventType[];
  if (role !== 'admin' && adminOnly.includes(ev.type)) return 'forbidden';
  const tie = state.ties[tieOfMatch(ev.matchId)];
  if (tie.status === 'pending') return 'teams_not_known';

  switch (ev.type) {
    case 'lineup_set': {
      const fmt = state.config.tieFormats[state.config.stages.find((s) => s.id === tie.stageId)!.tieFormat];
      const mf = fmt.matches.find((x) => x.code === m.code)!;
      if (!('pick' in mf.lineup)) return 'lineup_fixed';
      if (ev.slots.length !== mf.lineup.players || !ev.slots.every((s) => state.config.slots.includes(s))) return 'lineup_invalid';
      return m.status === 'scheduled' ? null : 'match_started';
    }
    case 'match_started':
      if (m.needsLineup) return 'needs_lineup';
      return m.status === 'scheduled' ? null : 'match_started';
    case 'point':
      if (m.needsLineup) return 'needs_lineup';
      if (m.status === 'skipped') return 'match_skipped';
      if (m.status === 'done') return 'match_over';
      if (rec.result || rec.walkover) return 'match_over';
      return null;
    case 'point_removed':
      if (!m.canRemove[ev.side]) return 'nothing_to_undo';
      if (role !== 'admin' && m.status === 'done' && m.endedBy !== 'play') return 'forbidden';
      return null;
    case 'undo':
      if (!m.canUndo) return 'nothing_to_undo';
      if (role !== 'admin' && m.status === 'done' && m.endedBy !== 'play' && m.endedBy !== 'retired') return 'forbidden';
      return null;
    case 'match_result_set':
      return validateResult(ev.games, m.rule);
    case 'walkover':
    case 'retire':
      if (role !== 'admin' && m.status === 'done') return 'match_over';
      if (ev.type === 'retire' && m.status === 'done' && m.endedBy !== 'retired') return 'match_over';
      return null;
    case 'match_reset':
      return m.status === 'scheduled' && !rec.started ? 'nothing_to_undo' : null;
  }
}
