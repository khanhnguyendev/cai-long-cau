/**
 * Starting points for a new tournament: pick one, then edit teams and rules in the admin.
 * The repo is public, so presets carry placeholder players; the real roster is entered in the
 * admin (or applied by the seed script from a git-ignored roster file).
 */
import type { TournamentConfigInput } from './config';

export interface Preset {
  id: string;
  name: string;
  description: string;
  config: TournamentConfigInput;
}

const placeholderTeams = (n: number, slots: string[], name = (i: number) => `Team ${i}`) =>
  Array.from({ length: n }, (_, k) => ({
    id: `t${k + 1}`,
    name: name(k + 1),
    players: Object.fromEntries(slots.map((s) => [s, `VĐV ${k + 1}${s}`])),
  }));

const SLOTS_AE = ['A', 'B', 'C', 'D', 'E'];

/** Cái Lồng Câu Tournament 2026, transcribed from the organizer's poster. */
const caiLongCau2026: TournamentConfigInput = {
  schemaVersion: 1,
  meta: {
    name: 'CÁI LỒNG CÂU TOURNAMENT',
    tagline: 'Smash for a cause',
    date: '2026-12-05',
    venue: 'Tây Ninh',
    referees: [],
    // ASSUMPTION: 2 courts (2 referees, 2 ties per round). The first tie of a round goes to court 1.
    courts: [
      { id: 'c1', name: 'Sân 1' },
      { id: 'c2', name: 'Sân 2' },
    ],
    branding: { primary: '#0b2a5b', accent: '#e8a922', background: null, logo: null },
  },
  // Each team has 5 player slots; a match pairs two of them.
  slots: SLOTS_AE,
  teams: placeholderTeams(4, SLOTS_AE),
  scoring: {
    // Poster: one game, rally to 25, win by 2; 29–29 → the next point wins (30–29).
    // ASSUMPTION: no change of ends inside the game (changeEndsAt: null).
    // ASSUMPTION: a walkover is scored 25–0 and counts in point difference.
    rally25: { bestOf: 1, pointsToWin: 25, winBy: 2, cap: 30, changeEndsAt: null, walkoverCountsPoints: true },
  },
  tieFormats: {
    // Poster: each "lượt đối đầu" is 3 doubles matches in the order AB → DE → AC.
    // DECIDED (2026-12-07): all 3 are always played, even at 2–0; every match counts in the standings.
    team3: {
      matches: [
        { code: 'AB', discipline: 'MD', lineup: { slots: ['A', 'B'] }, scoring: 'rally25' },
        { code: 'DE', discipline: 'MD', lineup: { slots: ['D', 'E'] }, scoring: 'rally25' },
        { code: 'AC', discipline: 'MD', lineup: { slots: ['A', 'C'] }, scoring: 'rally25' },
      ],
      decide: 'majority',
      playDeadRubbers: true,
    },
  },
  ranking: {
    // ASSUMPTION: 1 ranking point per tie won (a draw cannot happen with 3 matches).
    points: { win: 1, draw: 0, loss: 0 },
    // DECIDED (2026-12-07), BWF-style: tie points → head-to-head when exactly 2 teams are level
    // → match difference → point difference → points scored → organizer decides (coin toss).
    order: ['points', 'head_to_head', 'match_diff', 'point_diff', 'points_scored', 'manual'],
    headToHead: 'two_only',
  },
  stages: [
    {
      id: 'rr',
      name: 'Vòng loại',
      type: 'round_robin',
      tieFormat: 'team3',
      teams: 'all',
      legs: 1,
      // Poster order (not the circle method): Lượt 1: 1v2, 3v4 · Lượt 2: 1v3, 2v4 · Lượt 3: 1v4, 2v3.
      schedule: {
        rounds: [
          [
            ['t1', 't2'],
            ['t3', 't4'],
          ],
          [
            ['t1', 't3'],
            ['t2', 't4'],
          ],
          [
            ['t1', 't4'],
            ['t2', 't3'],
          ],
        ],
      },
    },
    {
      id: 'final',
      name: 'Vòng tranh hạng',
      type: 'placement',
      // DECIDED (2026-12-07): placement ties use the same 3-match format.
      tieFormat: 'team3',
      pairs: [
        { id: 'p12', name: 'Chung kết Nhất / Nhì', home: { stage: 'rr', rank: 1 }, away: { stage: 'rr', rank: 2 }, places: [1, 2] },
        { id: 'p34', name: 'Tranh hạng Ba / Tư', home: { stage: 'rr', rank: 3 }, away: { stage: 'rr', rank: 4 }, places: [3, 4] },
      ],
    },
  ],
};

/** The default badminton rule: best of 3 games to 21, win by 2, cap 30, ends change at 11 in game 3. */
const BO3_21 = { bestOf: 3, pointsToWin: 21, winBy: 2, cap: 30, changeEndsAt: 11, walkoverCountsPoints: true };

const standardBo3: TournamentConfigInput = {
  ...caiLongCau2026,
  meta: { ...caiLongCau2026.meta, name: 'Giải đồng đội', tagline: '', venue: '', date: '2027-01-01', referees: [] },
  scoring: { bo3_21: BO3_21 },
  tieFormats: {
    team3: {
      matches: [
        { code: 'AB', discipline: 'MD', lineup: { slots: ['A', 'B'] }, scoring: 'bo3_21' },
        { code: 'DE', discipline: 'MD', lineup: { slots: ['D', 'E'] }, scoring: 'bo3_21' },
        { code: 'AC', discipline: 'MD', lineup: { slots: ['A', 'C'] }, scoring: 'bo3_21' },
      ],
      decide: 'majority',
      playDeadRubbers: true,
    },
  },
  stages: [
    { id: 'rr', name: 'Vòng loại', type: 'round_robin', tieFormat: 'team3', teams: 'all', legs: 1, schedule: 'circle' },
    caiLongCau2026.stages[1],
  ],
};

const MIXED_SLOTS = ['M1', 'M2', 'W1', 'W2'];

/** 6 teams in 2 groups of 3, then semifinals (A1–B2, B1–A2), final and third place; 5-match mixed tie. */
const groupsSemis: TournamentConfigInput = {
  schemaVersion: 1,
  meta: {
    name: 'Giải đồng đội nam nữ',
    tagline: '',
    date: '2027-01-01',
    venue: '',
    referees: [],
    courts: [
      { id: 'c1', name: 'Sân 1' },
      { id: 'c2', name: 'Sân 2' },
      { id: 'c3', name: 'Sân 3' },
    ],
  },
  slots: MIXED_SLOTS,
  teams: placeholderTeams(6, MIXED_SLOTS),
  scoring: { bo3_21: BO3_21 },
  tieFormats: {
    mixed5: {
      matches: [
        { code: 'MS', discipline: 'MS', lineup: { slots: ['M1'] }, scoring: 'bo3_21' },
        { code: 'WS', discipline: 'WS', lineup: { slots: ['W1'] }, scoring: 'bo3_21' },
        { code: 'MD', discipline: 'MD', lineup: { slots: ['M1', 'M2'] }, scoring: 'bo3_21' },
        { code: 'WD', discipline: 'WD', lineup: { slots: ['W1', 'W2'] }, scoring: 'bo3_21' },
        { code: 'XD', discipline: 'XD', lineup: { slots: ['M2', 'W2'] }, scoring: 'bo3_21' },
      ],
      decide: 'majority',
      // Stop once a team has 3 wins.
      playDeadRubbers: false,
    },
  },
  ranking: {
    points: { win: 1, draw: 0, loss: 0 },
    order: ['points', 'head_to_head', 'match_diff', 'game_diff', 'point_diff', 'manual'],
    headToHead: 'two_only',
  },
  stages: [
    {
      id: 'groups',
      name: 'Vòng bảng',
      type: 'groups',
      tieFormat: 'mixed5',
      legs: 1,
      groups: [
        { id: 'a', name: 'Bảng A', teams: ['t1', 't2', 't3'] },
        { id: 'b', name: 'Bảng B', teams: ['t4', 't5', 't6'] },
      ],
    },
    {
      id: 'ko',
      name: 'Vòng loại trực tiếp',
      type: 'knockout',
      tieFormat: 'mixed5',
      thirdPlace: true,
      entrants: [
        { stage: 'groups', group: 'a', rank: 1 },
        { stage: 'groups', group: 'b', rank: 2 },
        { stage: 'groups', group: 'b', rank: 1 },
        { stage: 'groups', group: 'a', rank: 2 },
      ],
    },
  ],
};

/** Individual event: 8 players, single elimination, seeds 1–8 placed 1v8, 4v5, 3v6, 2v7. */
const singlesKnockout: TournamentConfigInput = {
  schemaVersion: 1,
  meta: { name: 'Giải đơn nam', tagline: '', date: '2027-01-01', venue: '', referees: [], courts: [{ id: 'c1', name: 'Sân 1' }, { id: 'c2', name: 'Sân 2' }] },
  slots: ['P'],
  teams: placeholderTeams(8, ['P'], (i) => `Hạt giống ${i}`),
  scoring: { bo3_21: BO3_21 },
  tieFormats: { single: { matches: [{ code: 'MS', discipline: 'MS', lineup: { slots: ['P'] }, scoring: 'bo3_21' }], decide: 'majority', playDeadRubbers: true } },
  ranking: { points: { win: 1, draw: 0, loss: 0 }, order: ['points', 'manual'], headToHead: 'two_only' },
  stages: [
    {
      id: 'ko',
      name: 'Loại trực tiếp',
      type: 'knockout',
      tieFormat: 'single',
      thirdPlace: false,
      entrants: [1, 8, 4, 5, 3, 6, 2, 7].map((n) => ({ team: `t${n}` })),
    },
  ],
};

export const PRESETS: Preset[] = [
  { id: 'cai-long-cau-2026', name: 'Cái Lồng Câu 2026', description: '4 đội × 5 VĐV, vòng tròn 3 lượt, mỗi lượt 3 trận đôi (AB → DE → AC) 1 ván 25 điểm, rồi tranh hạng 1–2 và 3–4.', config: caiLongCau2026 },
  { id: 'standard-bo3-21', name: 'Đồng đội 3 trận, 2/3 ván 21', description: 'Như Cái Lồng Câu nhưng mỗi trận đánh 2/3 ván 21 điểm; lịch vòng tròn tự sinh.', config: standardBo3 },
  { id: 'groups-6-semis', name: '6 đội, 2 bảng + bán kết', description: '2 bảng × 3 đội, mỗi lượt 5 trận (đơn nam, đơn nữ, đôi nam, đôi nữ, đôi nam nữ), dừng khi đủ 3 thắng; bán kết chéo, chung kết, tranh hạng ba.', config: groupsSemis },
  { id: 'singles-knockout-8', name: 'Đơn loại trực tiếp 8 VĐV', description: 'Giải cá nhân: 8 VĐV, loại trực tiếp theo hạt giống, 2/3 ván 21.', config: singlesKnockout },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? null;

/** Deep copy so callers can edit freely. */
export const presetConfig = (id: string): TournamentConfigInput | null => {
  const p = presetById(id);
  return p ? structuredClone(p.config) : null;
};
