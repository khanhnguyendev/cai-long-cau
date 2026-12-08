/**
 * Fixture skeleton: every tie of every stage, with a stable id. Teams of later stages are
 * Sources (rank of a stage, winner of a tie …) resolved once earlier results are in.
 * Ids depend only on the config, so results survive a regenerate whenever the tie still exists.
 *   round robin  `${stage}:r${round}:${home}-${away}`
 *   groups       `${stage}:${group}:r${round}:${home}-${away}`
 *   knockout     `${stage}:k${round}:${position}`, third place `${stage}:third`
 *   placement    `${stage}:${pair}`
 *   match        `${tie}:${code}`
 */
import type { Source, StageConfig, TournamentConfig } from './config';

export interface TieSlot {
  id: string;
  stageId: string;
  groupId: string | null;
  /** 1-based round inside the stage. */
  round: number;
  /** Position inside the round (0-based), used for court assignment and order. */
  order: number;
  court: string | null;
  home: Source;
  away: Source;
  /** Display key: pair name for placement, 'final' | 'sf' | 'qf' | 'r16' | 'third' for knockout. */
  label: string | null;
  /** Placement / knockout final: [winner's place, loser's place]. */
  places: [number, number] | null;
}

export interface RoundSlot {
  round: number;
  groupId: string | null;
  tieIds: string[];
  byes: string[];
}

export interface StageSkeleton {
  stage: StageConfig;
  rounds: RoundSlot[];
}

export interface Skeleton {
  stages: StageSkeleton[];
  ties: Map<string, TieSlot>;
  /** All ties in play order (stage, round, order). */
  order: string[];
}

/**
 * Circle method (polygon rotation): n teams → n−1 rounds (n even) or n rounds with one bye each (n odd).
 * The first team stays fixed and alternates home/away; the others rotate.
 */
export function circleRounds(teams: string[]): { pairs: [string, string][]; bye: string | null }[] {
  const list: (string | null)[] = teams.length % 2 ? [...teams, null] : [...teams];
  const n = list.length;
  const rounds: { pairs: [string, string][]; bye: string | null }[] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    let bye: string | null = null;
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a === null || b === null) {
        bye = (a ?? b) as string;
        continue;
      }
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      pairs.push(flip ? [b, a] : [a, b]);
    }
    rounds.push({ pairs, bye });
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}

const KO_LABEL = (roundsLeft: number) => (roundsLeft === 0 ? 'final' : roundsLeft === 1 ? 'sf' : roundsLeft === 2 ? 'qf' : `r${2 ** (roundsLeft + 1)}`);

export function buildSkeleton(c: TournamentConfig): Skeleton {
  const ties = new Map<string, TieSlot>();
  const stages: StageSkeleton[] = [];
  const courts = c.meta.courts.map((x) => x.id);
  const courtFor = (i: number) => courts[i % courts.length] ?? null;

  const add = (t: TieSlot) => {
    ties.set(t.id, t);
    return t.id;
  };

  const roundRobin = (stageId: string, groupId: string | null, teams: string[], legs: number, manual: { home: string; away: string; court?: string }[][] | null): RoundSlot[] => {
    let base: { pairs: { home: string; away: string; court?: string }[]; byes: string[] }[];
    if (manual) {
      base = manual.map((round) => {
        const playing = new Set(round.flatMap((p) => [p.home, p.away]));
        return { pairs: round, byes: teams.filter((t) => !playing.has(t)) };
      });
    } else {
      base = circleRounds(teams).map((r) => ({ pairs: r.pairs.map(([home, away]) => ({ home, away })), byes: r.bye ? [r.bye] : [] }));
    }
    const all = legs === 2 ? [...base, ...base.map((r) => ({ ...r, pairs: r.pairs.map((p) => ({ home: p.away, away: p.home, court: p.court })) }))] : base;
    const prefix = groupId ? `${stageId}:${groupId}` : stageId;
    return all.map((r, ri) => ({
      round: ri + 1,
      groupId,
      byes: r.byes,
      tieIds: r.pairs.map((p, pi) =>
        add({
          id: `${prefix}:r${ri + 1}:${p.home}-${p.away}`,
          stageId,
          groupId,
          round: ri + 1,
          order: pi,
          court: p.court ?? courtFor(pi),
          home: { team: p.home },
          away: { team: p.away },
          label: null,
          places: null,
        }),
      ),
    }));
  };

  for (const s of c.stages) {
    let rounds: RoundSlot[] = [];
    if (s.type === 'round_robin') {
      const teams = s.teams === 'all' ? c.teams.map((t) => t.id) : s.teams;
      const manual = s.schedule === 'circle' ? null : s.schedule.rounds.map((r) => r.map((p) => (Array.isArray(p) ? { home: p[0], away: p[1] } : p)));
      rounds = roundRobin(s.id, null, teams, s.legs, manual);
    } else if (s.type === 'groups') {
      // Interleave groups round by round so courts are shared fairly: G1 r1, G2 r1, G1 r2 …
      const perGroup = s.groups.map((g) => roundRobin(s.id, g.id, g.teams, s.legs, null));
      const maxR = Math.max(...perGroup.map((g) => g.length));
      for (let r = 0; r < maxR; r++) {
        let k = 0;
        for (const g of perGroup) {
          const rr = g[r];
          if (!rr) continue;
          for (const id of rr.tieIds) {
            const t = ties.get(id)!;
            t.order = k;
            t.court = courtFor(k++);
          }
          rounds.push(rr);
        }
      }
    } else if (s.type === 'knockout') {
      const total = Math.log2(s.entrants.length);
      let prev: string[] = [];
      for (let r = 1; r <= total; r++) {
        const count = s.entrants.length / 2 ** r;
        const ids: string[] = [];
        for (let i = 0; i < count; i++) {
          const home: Source = r === 1 ? s.entrants[2 * i] : { winnerOf: prev[2 * i] };
          const away: Source = r === 1 ? s.entrants[2 * i + 1] : { winnerOf: prev[2 * i + 1] };
          const left = total - r;
          ids.push(add({ id: `${s.id}:k${r}:${i + 1}`, stageId: s.id, groupId: null, round: r, order: i, court: courtFor(i), home, away, label: KO_LABEL(left), places: left === 0 ? [1, 2] : null }));
        }
        if (r === total && s.thirdPlace && prev.length === 2) {
          ids.unshift(add({ id: `${s.id}:third`, stageId: s.id, groupId: null, round: r, order: 0, court: courtFor(0), home: { loserOf: prev[0] }, away: { loserOf: prev[1] }, label: 'third', places: [3, 4] }));
          ties.get(ids[1])!.order = 1;
          ties.get(ids[1])!.court = courtFor(1);
        }
        rounds.push({ round: r, groupId: null, tieIds: ids, byes: [] });
        prev = ids.filter((x) => !x.endsWith(':third'));
      }
    } else if (s.type === 'placement') {
      const ids = s.pairs.map((p, i) => add({ id: `${s.id}:${p.id}`, stageId: s.id, groupId: null, round: 1, order: i, court: courtFor(i), home: p.home, away: p.away, label: p.name, places: p.places }));
      rounds = [{ round: 1, groupId: null, tieIds: ids, byes: [] }];
    }
    stages.push({ stage: s, rounds });
  }

  const order = stages.flatMap((st) => st.rounds.flatMap((r) => r.tieIds));
  return { stages, ties, order };
}

export const matchId = (tieId: string, code: string) => `${tieId}:${code}`;
/** The tie a match id belongs to (match codes never contain ':'). */
export const tieOfMatch = (mid: string) => mid.slice(0, mid.lastIndexOf(':'));
