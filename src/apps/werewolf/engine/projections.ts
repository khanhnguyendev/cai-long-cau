// Projections: the ONLY data that leaves the server for non-GM clients.
// Every field here must be safe for its audience. Covered by leak tests.

import { validateDeck } from './deck';
import { currentStep, remainingActorCards, STEP_LABEL, witchVictims } from './night';
import { recapFor, recapKeys, type Recap } from './recap';
import { ROLES } from './roles';
import type { DayStage, GameState, PendingKind, RoleId, Settings, StepKey, Team, VoteKind, Winner } from './types';
import { aliveNeighbours, maybeSeat, name } from './util';
import { nextDeadline } from './game';

export interface PublicSeat {
  id: number;
  name: string;
  alive: boolean;
  bot?: boolean;
  ready: boolean; // lobby only (false after the deal)
  captain: boolean;
  lostVote: boolean; // flipped Village Idiot
  role: RoleId | null; // only when publicly revealed
  deathAt: string | null;
}

export interface PublicSpeaking {
  kind: 'intro' | 'debate' | 'defense';
  auto: boolean;
  current: number | null;
  next: number | null;
  deadline: number | null;
  pausedRemaining: number | null;
  durationSec: number;
  done: number[];
  /** Manual mode: the current speaker said they are done; the GM calls the next one. */
  finished: boolean;
}

export interface PublicVote {
  kind: VoteKind;
  round: number;
  candidates: number[];
  eligible: number[];
  voted: number[]; // who has voted — never for whom
  deadline: number | null;
  pausedRemaining: number | null;
  allowBlank: boolean;
}

export interface PublicVoteResult {
  at: string;
  kind: VoteKind;
  round: number;
  tally: Record<string, number>;
  notVoted: number[];
  ballots?: Record<string, number | string>; // only when public vote is on
  note: string;
}

export type PublicSettings = Pick<
  Settings,
  'nightMode' | 'captainEnabled' | 'publicVote' | 'showWolfCount' | 'revealRolesOnDeath' | 'houseRuleDefense' | 'voteSeconds' | 'introSeconds' | 'debateSeconds'
>;

export interface PublicView {
  audience: 'screen' | 'player';
  phase: GameState['phase'];
  nightNum: number;
  dayNum: number;
  settings: PublicSettings;
  seats: PublicSeat[];
  locked: boolean;
  aliveCount: number;
  wolvesRemaining: number | null;
  day: {
    stage: DayStage;
    announcements: string[];
    speaking: PublicSpeaking | null;
    vote: PublicVote | null;
    lastResult: string | null;
    accused: number | null;
  } | null;
  pending: { kind: PendingKind; seat: number }[];
  lastVote: PublicVoteResult | null;
  log: { t: number; at: string; text: string }[];
  recaps: Recap[];
  winner: Winner | null;
  winners: number[];
  serverNow: number;
}

export interface NightPrompt {
  step: StepKey | 'peek';
  label: string;
  done: boolean;
  deadline: number | null;
  // step-specific options
  centerCards?: RoleId[];
  victims?: number[];
  witchHeal?: boolean;
  witchPoison?: boolean;
  guardLast?: number | null;
  actorCards?: RoleId[];
  piperNeed?: number;
  wolfVotes?: Record<number, number | null>;
  peeked?: boolean;
  infoText?: string;
}

export interface PlayerView extends PublicView {
  me: {
    seatId: number;
    name: string;
    alive: boolean;
    role: RoleId | null;
    team: Team | null;
    wolfSide: boolean;
    lostVote: boolean;
    canJudge: boolean;
  };
  knowledge: string[]; // private facts (lovers, siblings, pack, model…)
  pack: number[]; // other living wolf-side seats — wolves only
  notes: { at: string; text: string }[]; // private results (seer, fox…)
  prompt: NightPrompt | null;
  myPending: { id: string; kind: PendingKind; lynched?: number }[];
  myBallot: number | string | null;
  peekAlert: string | null; // wolves only
  allRoles: Record<number, RoleId | null> | null; // dead + GM toggle, or game end
}

function publicSettings(st: Settings): PublicSettings {
  return {
    nightMode: st.nightMode,
    captainEnabled: st.captainEnabled,
    publicVote: st.publicVote,
    showWolfCount: st.showWolfCount,
    revealRolesOnDeath: st.revealRolesOnDeath,
    houseRuleDefense: st.houseRuleDefense,
    voteSeconds: st.voteSeconds,
    introSeconds: st.introSeconds,
    debateSeconds: st.debateSeconds,
  };
}

export function projectPublic(s: GameState, audience: 'screen' | 'player', now: number): PublicView {
  const ended = s.phase === 'end';
  const seats: PublicSeat[] = s.seats.map((p) => ({
    id: p.id,
    name: p.name,
    alive: p.alive,
    bot: p.bot,
    ready: s.phase === 'lobby' && !!p.ready,
    captain: s.captain === p.id,
    lostVote: !!p.idiotRevealed,
    role: ended || p.roleRevealed || (!p.alive && s.settings.revealRolesOnDeath) ? p.role : null,
    deathAt: p.death?.at ?? null,
  }));
  const d = s.day;
  let speaking: PublicSpeaking | null = null;
  if (d?.speaking) {
    const sp = d.speaking;
    speaking = {
      kind: sp.kind,
      auto: sp.auto,
      current: sp.current,
      next: sp.current === null ? null : sp.order[sp.idx + 1] ?? null,
      deadline: sp.deadline,
      pausedRemaining: sp.pausedRemaining,
      durationSec: sp.durationSec,
      done: sp.order.slice(0, Math.max(0, sp.idx)),
      finished: !!sp.finished,
    };
  }
  let vote: PublicVote | null = null;
  if (d?.vote) {
    const v = d.vote;
    vote = {
      kind: v.kind,
      round: v.round,
      candidates: v.candidates,
      eligible: v.eligible,
      voted: Object.keys(v.ballots).map(Number),
      deadline: v.deadline,
      pausedRemaining: v.pausedRemaining,
      allowBlank: v.allowBlank,
    };
  }
  const lv = s.votes[s.votes.length - 1];
  const lastVote: PublicVoteResult | null = lv
    ? {
        at: lv.at,
        kind: lv.kind,
        round: lv.round,
        tally: lv.tally,
        notVoted: Object.entries(lv.ballots).filter(([, b]) => b === 'none').map(([k]) => Number(k)),
        ballots: s.settings.publicVote ? (lv.ballots as Record<string, number | string>) : undefined,
        note: lv.note,
      }
    : null;
  const recaps: Recap[] = [];
  for (const key of recapKeys(s)) {
    const vis = s.recaps[key];
    if (!vis) continue;
    if ((audience === 'screen' && vis.tv) || (audience === 'player' && vis.players)) {
      const r = recapFor(s, key, false);
      if (r) recaps.push(r);
    }
  }
  return {
    audience,
    phase: s.phase,
    nightNum: s.nightNum,
    dayNum: s.dayNum,
    settings: publicSettings(s.settings),
    seats,
    locked: !!s.locked,
    aliveCount: s.seats.filter((p) => p.alive).length,
    wolvesRemaining: s.settings.showWolfCount && s.phase !== 'lobby' ? s.seats.filter((p) => p.alive && p.wolfSide).length : null,
    day: d
      ? { stage: d.stage, announcements: d.announcements, speaking, vote, lastResult: d.lastResult, accused: d.accused }
      : null,
    pending: s.phase === 'day' ? s.pending.map((p) => ({ kind: p.kind, seat: p.seat })).filter((p) => p.kind !== 'servant_offer') : [],
    lastVote,
    log: s.log.filter((e) => e.vis === 'public').slice(-80).map((e) => ({ t: e.t, at: e.at, text: e.text })),
    recaps,
    winner: s.winner && ended ? s.winner : null,
    winners: ended ? s.winners : [],
    serverNow: now,
  };
}

export function projectPlayer(s: GameState, seatId: number, now: number): PlayerView {
  const base = projectPublic(s, 'player', now);
  const p = maybeSeat(s, seatId);
  if (!p) throw new Error('seat not found');
  const ended = s.phase === 'end';
  const knowledge: string[] = [];
  const role = p.role;
  if (p.alive || ended) {
    if (p.wolfSide && s.phase !== 'lobby') {
      const pack = s.seats.filter((q) => q.wolfSide && q.id !== p.id && q.alive).map((q) => q.name);
      knowledge.push(pack.length ? `Đồng đội sói: ${pack.join(', ')}` : 'Bạn là con sói duy nhất còn sống.');
    }
    if (role === 'sisters' || role === 'brothers') {
      const sib = s.seats.filter((q) => q.role === role && q.id !== p.id).map((q) => q.name);
      if (sib.length) knowledge.push(`${ROLES[role].name}: ${sib.join(', ')}`);
    }
    if (p.lover) {
      const other = s.seats.find((q) => q.lover && q.id !== p.id);
      if (other) knowledge.push(`Người yêu của bạn: ${other.name}`);
    }
    if (role === 'wild_child' && p.wildModel !== undefined) knowledge.push(`Hình mẫu: ${name(s, p.wildModel)}${p.wildTurned ? ' (đã chết — bạn đã hóa sói)' : ''}`);
    if (p.charmed) {
      const others = s.seats.filter((q) => q.charmed && q.alive && q.id !== p.id).map((q) => q.name);
      knowledge.push(`Bạn bị mê hoặc${others.length ? ` cùng: ${others.join(', ')}` : ''}.`);
    }
    if (p.infected) knowledge.push('Bạn đã bị lây nhiễm — bạn thuộc phe Sói.');
    if (role === 'elder') knowledge.push(`Số mạng còn lại: ${p.elderLives ?? 1}`);
    if (role === 'witch') knowledge.push(`Bình cứu: ${p.witchHeal ? 'còn' : 'đã dùng'} · Bình độc: ${p.witchPoison ? 'còn' : 'đã dùng'}`);
    if (role === 'fox' && p.foxPowerLost) knowledge.push('Bạn đã mất năng lực đánh hơi.');
    if (role === 'wolf_hound' && p.houndChoice) knowledge.push(`Bạn theo ${p.houndChoice === 'wolf' ? 'phe Sói' : 'phe Dân'}.`);
    if (s.villagePowersLost) knowledge.push('Dân làng đã mất hết năng lực đặc biệt.');
  }

  // Night prompt (auto mode only, alive actors of the current step).
  let prompt: NightPrompt | null = null;
  const st = s.phase === 'night' ? currentStep(s) : null;
  if (st && s.settings.nightMode === 'auto' && p.alive) {
    const a = s.night!.actions;
    if (st.actors.includes(p.id) && !['sisters', 'brothers', 'lovers', 'charmed'].includes(st.key)) {
      prompt = { step: st.key, label: STEP_LABEL[st.key], done: st.done, deadline: st.deadline };
      if (st.key === 'thief') prompt.centerCards = s.centerCards;
      if (st.key === 'witch') {
        prompt.victims = witchVictims(s);
        prompt.witchHeal = !!p.witchHeal;
        prompt.witchPoison = !!p.witchPoison;
      }
      if (st.key === 'guard') prompt.guardLast = p.guardLast ?? null;
      if (st.key === 'actor') {
        prompt.actorCards = remainingActorCards(s, p);
        prompt.guardLast = p.guardLast ?? null;
      }
      if (st.key === 'piper') prompt.piperNeed = Math.min(2, s.seats.filter((q) => q.alive && !q.charmed && q.role !== 'piper').length);
      if (st.key === 'wolves') prompt.wolfVotes = a.wolfVotes ?? {};
      if (st.key === 'cursed') prompt.victims = a.wolves?.target !== null && a.wolves?.target !== undefined ? [a.wolves.target] : [];
      if (st.key === 'big_bad_wolf' && a.wolves?.target !== null && a.wolves?.target !== undefined) prompt.victims = [a.wolves.target];
    } else if (st.actors.includes(p.id)) {
      // info-only wake-ups
      const txt =
        st.key === 'lovers' ? knowledge.find((k) => k.startsWith('Người yêu')) :
        st.key === 'charmed' ? knowledge.find((k) => k.startsWith('Bạn bị mê hoặc')) :
        knowledge.find((k) => k.startsWith(ROLES[p.role ?? 'villager'].name));
      prompt = { step: st.key, label: STEP_LABEL[st.key], done: true, deadline: st.deadline, infoText: txt ?? '' };
    } else if (st.key === 'wolves' && p.role === 'little_girl' && !s.villagePowersLost) {
      prompt = { step: 'peek', label: 'Cô Bé', done: !!a.littleGirl?.peeked, deadline: st.deadline, peeked: !!a.littleGirl?.peeked };
    }
  }

  const myPending = s.pending.filter((x) => x.seat === p.id).map((x) => ({ id: x.id, kind: x.kind, lynched: x.data?.lynched }));
  const v = s.day?.vote;
  const myBallot = v && v.ballots[p.id] !== undefined ? v.ballots[p.id] : null;
  let peekAlert: string | null = null;
  if (p.wolfSide && p.alive && s.peekAlert && s.phase === 'night') {
    peekAlert = s.peekAlert.caughtName ? `Cô Bé đang hé mắt — đó là ${s.peekAlert.caughtName}!` : 'Có người đang hé mắt nhìn bầy sói!';
  }
  const seeAll = ended || (!p.alive && s.settings.deadSeeRoles);
  const allRoles = seeAll ? Object.fromEntries(s.seats.map((q) => [q.id, q.role])) : null;

  return {
    ...base,
    me: {
      seatId: p.id,
      name: p.name,
      alive: p.alive,
      role,
      team: role ? (p.wolfSide ? 'wolf' : ROLES[role].team === 'wolf' ? 'wolf' : ROLES[role].team) : null,
      wolfSide: p.wolfSide,
      lostVote: !!p.idiotRevealed,
      canJudge: role === 'judge' && p.alive && !p.judgeUsed && !s.villagePowersLost && s.phase === 'day',
    },
    knowledge,
    pack: p.wolfSide && p.alive && s.phase !== 'lobby' ? s.seats.filter((q) => q.wolfSide && q.alive && q.id !== p.id).map((q) => q.id) : [],
    notes: s.privateNotes.filter((n) => n.seat === p.id).map((n) => ({ at: n.at, text: n.text })),
    prompt,
    myPending,
    myBallot,
    peekAlert,
    allRoles,
  };
}

/** GM gets the full state plus helpers. */
export interface GMView {
  state: GameState;
  deckCheck: { errors: string[]; warnings: string[] };
  witchVictims: number[];
  nextDeadline: number | null;
  recaps: Recap[];
  neighbours: Record<number, { left?: number; right?: number }>;
  serverNow: number;
}

export function projectGM(s: GameState, now: number): GMView {
  const recaps: Recap[] = [];
  for (const key of recapKeys(s)) {
    const r = recapFor(s, key, true);
    if (r) recaps.push(r);
  }
  if (s.phase !== 'end' && s.phase !== 'lobby') {
    const r = recapFor(s, 'game', true);
    if (r) recaps.push({ ...r, title: 'Tóm tắt cả ván (đến hiện tại)' });
  }
  const neighbours: GMView['neighbours'] = {};
  for (const p of s.seats) {
    const { left, right } = aliveNeighbours(s, p.id);
    neighbours[p.id] = { left: left?.id, right: right?.id };
  }
  return {
    state: s,
    deckCheck: validateDeck(s.deck, s.seats.length, s.settings),
    witchVictims: s.phase === 'night' ? witchVictims(s) : [],
    nextDeadline: nextDeadline(s),
    recaps,
    neighbours,
    serverNow: now,
  };
}

/** For the GM, a public recap preview (what TV/players would see). */
export function publicRecapPreview(s: GameState, key: string): Recap | null {
  return recapFor(s, key, false);
}

export const teamOfRole = (r: RoleId): Team => ROLES[r].team;

/**
 * Which audiences see a different projection after a state change.
 * Used to decide which realtime topics get a ping (so night actions don't light up other phones).
 */
export function changedAudiences(prev: GameState, next: GameState): { public: boolean; seats: number[] } {
  const pub = (s: GameState) => JSON.stringify([projectPublic(s, 'screen', 0), projectPublic(s, 'player', 0)]);
  const seats: number[] = [];
  for (const seat of next.seats) {
    const before = prev.seats.some((x) => x.id === seat.id) ? JSON.stringify(projectPlayer(prev, seat.id, 0)) : '';
    if (before !== JSON.stringify(projectPlayer(next, seat.id, 0))) seats.push(seat.id);
  }
  return { public: pub(prev) !== pub(next), seats };
}
