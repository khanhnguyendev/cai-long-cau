// Core types for the Werewolf rules engine. Pure data — no I/O.

export type RoleId =
  | 'werewolf'
  | 'big_bad_wolf'
  | 'cursed_father'
  | 'white_werewolf'
  | 'villager'
  | 'seer'
  | 'witch'
  | 'hunter'
  | 'cupid'
  | 'little_girl'
  | 'guard'
  | 'elder'
  | 'scapegoat'
  | 'idiot'
  | 'sisters'
  | 'brothers'
  | 'fox'
  | 'bear_tamer'
  | 'knight'
  | 'judge'
  | 'servant'
  | 'actor'
  | 'raven'
  | 'wolf_hound'
  | 'wild_child'
  | 'thief'
  | 'piper'
  | 'angel';

export type Team = 'wolf' | 'village' | 'solo';
export type NightMode = 'manual' | 'auto';
export type DealMode = 'app' | 'physical';
export type Winner = 'village' | 'wolves' | 'lovers' | 'white_werewolf' | 'piper' | 'angel' | 'none';

export type DeathCause =
  | 'wolves'
  | 'big_bad_wolf'
  | 'white_werewolf'
  | 'poison'
  | 'lover'
  | 'hunter'
  | 'lynch'
  | 'scapegoat'
  | 'knight_rust'
  | 'gm';

export interface Seat {
  id: number; // stable id (never reused inside a room)
  name: string;
  bot?: boolean; // demo seats
  ready?: boolean; // lobby: player pressed "Sẵn sàng" (bots are always ready)
  role: RoleId | null; // null = not yet identified (physical deal)
  originalRole: RoleId | null;
  alive: boolean;
  wolfSide: boolean; // wakes with the wolves / counts as a wolf for win checks
  death?: { cause: DeathCause; at: string }; // at = phase label, e.g. "N2" / "D3"
  // flags
  elderLives?: number;
  idiotRevealed?: boolean; // lost voting right
  infected?: boolean;
  charmed?: boolean;
  lover?: boolean;
  foxPowerLost?: boolean;
  witchHeal?: boolean; // potion still available
  witchPoison?: boolean;
  cursedUsed?: boolean;
  judgeUsed?: boolean;
  houndChoice?: 'wolf' | 'village';
  wildModel?: number;
  wildTurned?: boolean;
  actorUsed?: RoleId[];
  guardLast?: number | null;
  roleRevealed?: boolean; // publicly revealed (e.g. idiot flipped)
}

export interface Settings {
  nightMode: NightMode;
  dealMode: DealMode;
  captainEnabled: boolean;
  revealRolesOnDeath: boolean;
  showWolfCount: boolean;
  publicVote: boolean;
  scriptLargeText: boolean;
  guardWitchSameTarget: 'survives' | 'dies';
  tieRule: 'revote' | 'scapegoat';
  houseRuleDefense: boolean;
  accusedMayVote: boolean;
  deadSeeRoles: boolean;
  autoShowRecaps: boolean;
  wolvesWinOnParity: boolean;
  introSeconds: number; // 30..60
  debateSeconds: number; // per speaker
  voteSeconds: number; // 30..45
  defenseSeconds: number;
  nightStepSeconds: number; // auto mode max per step
  speakingAuto: boolean;
  littleGirlCaughtChance: number; // 0..1
  actorCards: RoleId[];
}

export type StepKey =
  | 'identify'
  | 'thief'
  | 'wolf_hound'
  | 'cupid'
  | 'lovers'
  | 'wild_child'
  | 'actor'
  | 'guard'
  | 'seer'
  | 'fox'
  | 'sisters'
  | 'brothers'
  | 'raven'
  | 'wolves'
  | 'cursed'
  | 'big_bad_wolf'
  | 'white_werewolf'
  | 'witch'
  | 'piper'
  | 'charmed';

export interface NightStep {
  key: StepKey;
  role: RoleId | null; // role (or null for group steps)
  actors: number[]; // seat ids that act (alive, identified). Empty = decoy step.
  startedAt: number | null;
  minEnd: number | null; // auto: earliest end, randomised to hide timing
  endAt: number | null; // auto: when the step will end (null until known)
  deadline: number | null; // auto: hard deadline
  done: boolean;
}

// Data recorded per step. Optional fields; validated per step.
export interface NightActions {
  identify?: Record<string, number[]>; // roleId -> seat ids (physical deal)
  thief?: { take: 0 | 1 | null };
  wolf_hound?: { side: 'wolf' | 'village' };
  cupid?: { lovers: [number, number] };
  wild_child?: { model: number };
  actor?: { card: RoleId; target?: number; targets?: number[] };
  guard?: { target: number | null };
  seer?: { target: number };
  fox?: { target: number };
  raven?: { target: number | null };
  wolves?: { target: number | null };
  wolfVotes?: Record<number, number | null>; // wolf seat -> target
  littleGirl?: { peeked: boolean; sawWolf?: number; caught?: boolean };
  cursed?: { infect: boolean };
  big_bad_wolf?: { target: number | null };
  white_werewolf?: { target: number | null };
  witch?: { heal: number | null; poison: number | null };
  piper?: { targets: number[] };
}

export interface NightState {
  n: number;
  steps: NightStep[];
  idx: number;
  actions: NightActions;
  // private results to deliver
  results: PrivateNote[];
}

export interface PrivateNote {
  seat: number;
  text: string;
  at: string;
}

export type PendingKind = 'hunter' | 'captain_successor' | 'scapegoat_choose' | 'servant_offer';

export interface Pending {
  id: string;
  kind: PendingKind;
  seat: number; // who must decide
  deadline: number | null;
  data?: { lynched?: number };
}

export type VoteKind = 'captain' | 'lynch' | 'confirm';

export interface VoteState {
  kind: VoteKind;
  round: number; // 1 = first vote, 2 = revote among tied
  candidates: number[]; // for confirm: [accused]
  ballots: Record<number, number | 'blank' | 'live' | 'die'>;
  eligible: number[];
  deadline: number | null;
  pausedRemaining: number | null;
  allowBlank: boolean;
}

export interface VoteRecord {
  at: string;
  kind: VoteKind;
  round: number;
  ballots: Record<number, number | 'blank' | 'live' | 'die' | 'none'>;
  tally: Record<string, number>;
  result: number | null; // eliminated/elected seat or null
  note: string;
}

export interface SpeakingState {
  kind: 'intro' | 'debate' | 'defense';
  auto: boolean;
  order: number[];
  idx: number;
  current: number | null;
  deadline: number | null;
  pausedRemaining: number | null;
  durationSec: number;
  /** Manual mode: the speaker tapped "Nói xong" and waits for the GM to call the next one. */
  finished?: boolean;
}

export type DayStage =
  | 'dawn' // announcements + pending interrupts
  | 'captain_vote'
  | 'discussion'
  | 'vote'
  | 'defense'
  | 'confirm_vote'
  | 'result';

export interface DayState {
  n: number;
  stage: DayStage;
  announcements: string[];
  speaking: SpeakingState | null;
  vote: VoteState | null;
  lastResult: string | null;
  lynchCount: number; // how many lynch votes resolved today
  judgeSecondVote: boolean;
  accused: number | null;
  votersAllowed: number[] | null; // scapegoat restriction
}

export type Visibility = 'public' | 'gm';

export interface LogEvent {
  t: number;
  at: string; // phase label N1 / D1 / L (lobby) / E (end)
  vis: Visibility;
  text: string;
}

export interface RecapVisibility {
  tv: boolean;
  players: boolean;
}

export interface GameState {
  phase: 'lobby' | 'night' | 'day' | 'end';
  settings: Settings;
  deck: Partial<Record<RoleId, number>>;
  seats: Seat[]; // seating order
  nextSeatId: number;
  centerCards: RoleId[]; // thief cards
  captain: number | null;
  captainHistory: { at: string; seat: number; how: string }[];
  loversHistory: { at: string; seats: [number, number] }[];
  villagePowersLost: boolean;
  firstKillDone: boolean; // big bad wolf condition: a wolf-side seat has died
  pendingKnightRust: number | null; // wolf seat that dies next dawn
  ravenMark: number | null;
  nightNum: number;
  dayNum: number;
  night: NightState | null;
  day: DayState | null;
  pending: Pending[];
  votes: VoteRecord[];
  log: LogEvent[];
  privateNotes: PrivateNote[]; // results delivered to individual seats
  recaps: Record<string, RecapVisibility>; // key: N1..Nn, D1.., 'game'
  winner: Winner | null;
  winners: number[];
  peekAlert: { at: string; caughtName?: string } | null;
  nextDayVoters: number[] | null; // scapegoat restriction for the next day
  lastRngSeed: number;
  locked?: boolean; // GM closed the room to new players (the join route checks it)
}

export type Actor = { kind: 'gm' } | { kind: 'player'; seat: number } | { kind: 'system' };

export interface EngineResult {
  state: GameState;
  error?: string;
  warnings?: string[];
}
