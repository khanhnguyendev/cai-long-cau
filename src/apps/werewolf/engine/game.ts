import { deckToList, validateDeck, type Deck } from './deck';
import {

  judgeSignal,
  resolvePending,
  resolveVote,
  speakerDone,
  speakerNext,
  speakerStart,
  startSpeaking,
  startVote,
  castVote,
  timerAdd,
  timerPause,
  timerResume,
} from './day';
import { kill } from './deaths';
import {
  advanceStep,
  applyStep,
  assignRole,
  currentStep,
  finalizeTimedOut,
  littleGirlPeek,
  markDone,
  startNight,
  validateStep,
  wolfVote,
} from './night';
import { ACTOR_CARD_OPTIONS, ROLES } from './roles';
import { shuffle, type Rng } from './rng';
import type { Actor, EngineResult, GameState, RoleId, Settings, StepKey } from './types';
import { RuleError, clone, fail, log, seat, uid } from './util';
import { checkWin } from './win';

export const DEFAULT_SETTINGS: Settings = {
  nightMode: 'manual',
  dealMode: 'app',
  captainEnabled: true,
  revealRolesOnDeath: false,
  showWolfCount: false,
  publicVote: true,
  scriptLargeText: true,
  guardWitchSameTarget: 'survives',
  tieRule: 'revote',
  houseRuleDefense: false,
  accusedMayVote: false,
  deadSeeRoles: false,
  autoShowRecaps: false,
  wolvesWinOnParity: false,
  introSeconds: 45,
  debateSeconds: 60,
  voteSeconds: 40,
  defenseSeconds: 60,
  nightStepSeconds: 25,
  speakingAuto: false,
  littleGirlCaughtChance: 0.2,
  actorCards: ['seer', 'guard', 'fox'],
};

export function createGame(settings: Partial<Settings> = {}): GameState {
  return {
    phase: 'lobby',
    settings: { ...DEFAULT_SETTINGS, ...settings },
    deck: {},
    seats: [],
    nextSeatId: 1,
    centerCards: [],
    captain: null,
    captainHistory: [],
    loversHistory: [],
    villagePowersLost: false,
    firstKillDone: false,
    pendingKnightRust: null,
    ravenMark: null,
    nightNum: 0,
    dayNum: 0,
    night: null,
    day: null,
    pending: [],
    votes: [],
    log: [],
    privateNotes: [],
    recaps: {},
    winner: null,
    winners: [],
    peekAlert: null,
    nextDayVoters: null,
    lastRngSeed: 0,
  };
}

export type Action =
  // lobby (GM)
  | { type: 'add_seat'; name: string; bot?: boolean } // server: player join
  | { type: 'rename_seat'; seat: number; name: string }
  | { type: 'remove_seat'; seat: number }
  | { type: 'set_locked'; locked: boolean }
  | { type: 'move_seat'; seat: number; dir: -1 | 1 }
  | { type: 'set_deck'; deck: Deck }
  | { type: 'update_settings'; patch: Partial<Settings> }
  | { type: 'deal' }
  | { type: 'restart' }
  | { type: 'set_ready'; ready: boolean; seat?: number } // player: own seat; GM: any seat (phone-less players)
  // night
  | { type: 'night_submit'; step: StepKey; data: Record<string, unknown>; ack?: boolean } // GM (manual / override)
  | { type: 'night_act'; step: StepKey; data: Record<string, unknown> } // player (auto)
  | { type: 'night_skip' } // GM
  | { type: 'wolf_vote'; target: number | null }
  | { type: 'peek' }
  // day
  | { type: 'start_day' }
  | { type: 'speak_start'; kind: 'intro' | 'debate'; auto: boolean }
  | { type: 'speaker_timer' }
  | { type: 'speaker_next'; seat?: number | null }
  | { type: 'speaker_done' } // player: the current speaker ends their turn early
  | { type: 'timer_pause' }
  | { type: 'timer_resume' }
  | { type: 'timer_add'; sec: number }
  | { type: 'vote_start'; kind: 'captain' | 'lynch' }
  | { type: 'vote_cast'; target: number | 'blank' | 'live' | 'die'; seat?: number }
  | { type: 'vote_close' }
  | { type: 'defense_end' }
  | { type: 'judge_signal' }
  | { type: 'pending_resolve'; id: string; target?: number | null; targets?: number[]; accept?: boolean }
  | { type: 'start_night' }
  | { type: 'gm_kill'; seat: number }
  // recaps
  | { type: 'recap_set'; key: string; tv?: boolean; players?: boolean }
  // time
  | { type: 'tick' };

const GM_ONLY = new Set<Action['type']>([
  'rename_seat', 'remove_seat', 'set_locked', 'move_seat', 'set_deck', 'update_settings', 'deal', 'restart', 'night_submit', 'night_skip',
  'start_day', 'speak_start', 'speaker_timer', 'speaker_next', 'timer_pause', 'timer_resume', 'timer_add', 'vote_start',
  'vote_close', 'defense_end', 'start_night', 'gm_kill', 'recap_set',
]);

/**
 * Apply an action. Never mutates the input. Errors are returned (not thrown).
 * `warnings` are returned when a GM step has warnings that were not acknowledged.
 */
export function apply(prev: GameState, action: Action, actor: Actor, now: number, rng: Rng): EngineResult {
  const s = clone(prev);
  try {
    if (GM_ONLY.has(action.type) && actor.kind === 'player') fail('Chỉ quản trò mới làm được việc này.');
    const r = dispatch(s, action, actor, now, rng);
    if (r) return { state: prev, warnings: r.warnings };
    return { state: s };
  } catch (e) {
    if (e instanceof RuleError) return { state: prev, error: e.message };
    throw e;
  }
}

function playerSeat(actor: Actor): number {
  if (actor.kind !== 'player') fail('Hành động này dành cho người chơi.');
  return actor.seat;
}

function dispatch(s: GameState, a: Action, actor: Actor, now: number, rng: Rng): { warnings: string[] } | void {
  switch (a.type) {
    // ----- lobby -----
    case 'add_seat': {
      if (s.phase !== 'lobby') fail('Ván đã bắt đầu, không thể vào thêm.');
      if (s.seats.length >= 20) fail('Phòng đã đủ 20 người.');
      const nm = a.name.trim().slice(0, 24);
      if (!nm) fail('Tên không được để trống.');
      if (s.seats.some((p) => p.name.toLowerCase() === nm.toLowerCase())) fail('Tên này đã có người dùng.');
      s.seats.push({ id: s.nextSeatId++, name: nm, bot: a.bot, ready: !!a.bot, role: null, originalRole: null, alive: true, wolfSide: false });
      return;
    }
    case 'rename_seat': {
      const nm = a.name.trim().slice(0, 24);
      if (!nm) fail('Tên không được để trống.');
      seat(s, a.seat).name = nm;
      return;
    }
    case 'set_ready': {
      if (s.phase !== 'lobby') fail('Chỉ báo sẵn sàng được ở phòng chờ.');
      let id: number;
      if (actor.kind === 'gm') {
        if (a.seat === undefined) fail('Chọn người chơi.');
        id = a.seat;
      } else id = playerSeat(actor);
      seat(s, id).ready = a.ready;
      return;
    }
    case 'remove_seat':
      if (s.phase !== 'lobby') fail('Chỉ xóa được ở phòng chờ.');
      s.seats = s.seats.filter((p) => p.id !== a.seat);
      return;
    case 'set_locked':
      s.locked = a.locked;
      return;
    case 'move_seat': {
      if (s.phase !== 'lobby') fail('Chỉ đổi chỗ được ở phòng chờ.');
      const i = s.seats.findIndex((p) => p.id === a.seat);
      const j = i + a.dir;
      if (i < 0 || j < 0 || j >= s.seats.length) return;
      [s.seats[i], s.seats[j]] = [s.seats[j], s.seats[i]];
      return;
    }
    case 'set_deck':
      if (s.phase !== 'lobby') fail('Chỉ đổi bộ bài được ở phòng chờ.');
      s.deck = Object.fromEntries(Object.entries(a.deck).filter(([r, n]) => r in ROLES && (n ?? 0) > 0)) as Deck;
      return;
    case 'update_settings': {
      const p = { ...a.patch };
      if (s.phase !== 'lobby') {
        delete p.nightMode;
        delete p.dealMode;
      }
      if (p.actorCards) p.actorCards = p.actorCards.filter((c) => ACTOR_CARD_OPTIONS.includes(c)).slice(0, 3);
      s.settings = { ...s.settings, ...p };
      if (s.settings.dealMode === 'physical' && s.settings.nightMode === 'auto') s.settings.dealMode = 'app';
      clampSettings(s.settings);
      return;
    }
    case 'deal':
      return deal(s, now, rng);
    case 'restart': {
      const seats = s.seats.map((p) => ({ id: p.id, name: p.name, bot: p.bot, ready: !!p.bot, role: null, originalRole: null, alive: true, wolfSide: false }));
      const fresh = createGame(s.settings);
      Object.assign(s, fresh, { seats, deck: s.deck, nextSeatId: s.nextSeatId, locked: s.locked });
      return;
    }

    // ----- night -----
    case 'night_submit': {
      requireNight(s);
      const st = currentStep(s);
      if (!st || st.key !== a.step) fail('Bước đêm đã thay đổi, hãy tải lại.');
      const c = validateStep(s, a.step, a.data, null);
      if (c.errors.length) fail(c.errors.join(' '));
      if (c.warnings.length && !a.ack && s.settings.nightMode === 'manual') return { warnings: c.warnings };
      if (!st.done) applyStep(s, a.step, a.data, now);
      if (s.settings.nightMode === 'manual') {
        st.done = true;
        advanceStep(s, now, rng);
      } else {
        markDone(s, now);
        log(s, 'gm', `[GM] Quản trò thực hiện thay bước ${a.step}.`, now);
      }
      return;
    }
    case 'night_act': {
      requireNight(s);
      if (s.settings.nightMode !== 'auto') fail('Chế độ thủ công: quản trò nhập hành động.');
      const me = playerSeat(actor);
      const st = currentStep(s);
      if (!st || st.key !== a.step || !st.actors.includes(me)) fail('Không phải lượt của bạn.');
      if (st.done) fail('Bạn đã thực hiện hành động rồi.');
      if (a.step === 'wolves') fail('Hãy dùng phiếu của bầy sói.');
      const c = validateStep(s, a.step, a.data, me);
      if (c.errors.length) fail(c.errors.join(' '));
      applyStep(s, a.step, a.data, now);
      markDone(s, now);
      return;
    }
    case 'night_skip': {
      requireNight(s);
      const st = currentStep(s);
      if (!st) fail('Không có bước nào.');
      if (s.settings.nightMode === 'manual') {
        st.done = true;
        log(s, 'gm', `[GM] Bỏ qua bước ${st.key}.`, now);
        advanceStep(s, now, rng);
      } else {
        if (!st.done) finalizeTimedOut(s, now);
        st.endAt = now;
      }
      return;
    }
    case 'wolf_vote': {
      requireNight(s);
      if (s.settings.nightMode !== 'auto') fail('Chỉ dùng trong chế độ tự động.');
      wolfVote(s, playerSeat(actor), a.target, now);
      return;
    }
    case 'peek': {
      requireNight(s);
      if (s.settings.nightMode !== 'auto') fail('Chỉ dùng trong chế độ tự động.');
      littleGirlPeek(s, playerSeat(actor), now, rng);
      return;
    }

    // ----- day -----
    case 'start_day': {
      const d = requireDayState(s);
      if (s.pending.length) fail('Còn việc cần xử lý trước (Thợ Săn / Đội Trưởng...).');
      if (d.stage !== 'dawn') fail('Ngày đã bắt đầu.');
      if (s.settings.captainEnabled && s.captain === null) startVote(s, 'captain', now);
      else startSpeaking(s, s.dayNum === 1 ? 'intro' : 'debate', s.settings.speakingAuto, now);
      return;
    }
    case 'speak_start':
      startSpeaking(s, a.kind, a.auto, now);
      return;
    case 'speaker_timer':
      speakerStart(s, now);
      return;
    case 'speaker_next':
      speakerNext(s, now, a.seat);
      return;
    case 'speaker_done':
      speakerDone(s, playerSeat(actor), now);
      return;
    case 'timer_pause':
      timerPause(s, now);
      return;
    case 'timer_resume':
      timerResume(s, now);
      return;
    case 'timer_add':
      timerAdd(s, Math.max(1, Math.min(120, a.sec)));
      return;
    case 'vote_start':
      startVote(s, a.kind, now);
      return;
    case 'vote_cast': {
      let voter: number;
      if (actor.kind === 'gm') {
        if (a.seat === undefined) fail('Chọn người bỏ phiếu thay.');
        voter = a.seat;
        log(s, 'gm', `[GM] Quản trò bỏ phiếu thay ${seat(s, voter).name}.`, now);
      } else voter = playerSeat(actor);
      castVote(s, voter, a.target);
      return;
    }
    case 'vote_close':
      resolveVote(s, now, rng);
      return;
    case 'defense_end': {
      const d = requireDayState(s);
      if (d.stage !== 'defense' || d.accused === null) fail('Không có ai đang biện hộ.');
      startVote(s, 'confirm', now, [d.accused], 1);
      return;
    }
    case 'judge_signal':
      judgeSignal(s, playerSeat(actor), now);
      return;
    case 'pending_resolve': {
      const pd = s.pending.find((p) => p.id === a.id);
      if (!pd) fail('Việc này đã được xử lý.');
      if (actor.kind === 'player' && actor.seat !== pd.seat) fail('Không phải lượt của bạn.');
      resolvePending(s, a.id, { target: a.target, targets: a.targets, accept: a.accept }, now, rng);
      return;
    }
    case 'start_night': {
      if (s.phase !== 'day') fail('Chỉ bắt đầu đêm từ ban ngày.');
      if (s.pending.length) fail('Còn việc cần xử lý trước (Thợ Săn / Đội Trưởng...).');
      if (s.day?.vote) fail('Đang bỏ phiếu — hãy kết thúc trước.');
      if (checkWin(s, now)) return;
      startNight(s, now, rng);
      return;
    }
    case 'gm_kill': {
      if (s.phase !== 'day' && s.phase !== 'night') fail('Ván chưa bắt đầu.');
      kill(s, a.seat, 'gm', now, () => uid(rng));
      checkWin(s, now);
      return;
    }

    // ----- recaps -----
    case 'recap_set': {
      if (!/^(N\d+|D\d+|game)$/.test(a.key)) fail('Bản tóm tắt không hợp lệ.');
      const cur = s.recaps[a.key] ?? { tv: false, players: false };
      s.recaps[a.key] = { tv: a.tv ?? cur.tv, players: a.players ?? cur.players };
      return;
    }

    case 'tick':
      tick(s, now, rng);
      return;
  }
}

function requireNight(s: GameState) {
  if (s.phase !== 'night' || !s.night) fail('Chỉ thực hiện được vào ban đêm.');
}
function requireDayState(s: GameState) {
  if (s.phase !== 'day' || !s.day) fail('Chỉ thực hiện được vào ban ngày.');
  return s.day;
}

function clampSettings(st: Settings) {
  const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  st.introSeconds = c(st.introSeconds, 15, 120);
  st.debateSeconds = c(st.debateSeconds, 15, 600);
  st.voteSeconds = c(st.voteSeconds, 15, 120);
  st.defenseSeconds = c(st.defenseSeconds, 15, 180);
  st.nightStepSeconds = c(st.nightStepSeconds, 12, 90);
  st.littleGirlCaughtChance = Math.max(0, Math.min(1, st.littleGirlCaughtChance));
}

function deal(s: GameState, now: number, rng: Rng) {
  if (s.phase !== 'lobby') fail('Ván đã bắt đầu.');
  const check = validateDeck(s.deck, s.seats.length, s.settings);
  if (check.errors.length) fail(check.errors.join(' '));
  if (s.settings.dealMode === 'physical' && s.settings.nightMode === 'auto') fail('Bài vật lý chỉ dùng với chế độ đêm thủ công.');
  if (s.settings.dealMode === 'app') {
    const cards = shuffle(rng, deckToList(s.deck));
    s.seats.forEach((p, i) => assignRole(p, cards[i]));
    s.centerCards = cards.slice(s.seats.length) as RoleId[];
  } else {
    s.centerCards = [];
  }
  log(s, 'public', `Ván bắt đầu với ${s.seats.length} người chơi.`, now);
  log(s, 'gm', `[GM] Chia bài: ${s.seats.map((p) => `${p.name}=${p.role ?? '?'}`).join(', ')}${s.centerCards.length ? `; bài thừa: ${s.centerCards.join(', ')}` : ''}.`, now);
  startNight(s, now, rng);
}

/** Time-based progression. Safe to call any time (idempotent). */
export function tick(s: GameState, now: number, rng: Rng) {
  if (s.phase === 'night' && s.night && s.settings.nightMode === 'auto') {
    // may advance several steps if many are due
    for (let guard = 0; guard < 40 && s.phase === 'night'; guard++) {
      const st = currentStep(s);
      if (!st) break;
      const due = (st.endAt !== null && now >= st.endAt) || (st.deadline !== null && now >= st.deadline);
      if (!due) break;
      if (!st.done) finalizeTimedOut(s, now);
      advanceStep(s, now, rng);
      // newly started steps begin "now"; stop so their timers run
      break;
    }
    return;
  }
  if (s.phase === 'day' && s.day) {
    const d = s.day;
    if (d.vote && d.vote.deadline !== null && now >= d.vote.deadline) {
      resolveVote(s, now, rng);
      return;
    }
    const sp = d.speaking;
    if (sp && sp.deadline !== null && now >= sp.deadline) {
      if (sp.kind === 'defense' && d.stage === 'defense' && d.accused !== null) {
        startVote(s, 'confirm', now, [d.accused], 1);
      } else if (sp.auto) {
        speakerNext(s, now);
      } else {
        sp.deadline = null; // manual: GM picks next
      }
    }
  }
}

export function nextDeadline(s: GameState): number | null {
  if (s.phase === 'night' && s.night && s.settings.nightMode === 'auto') {
    const st = currentStep(s);
    if (!st) return null;
    const cands = [st.endAt, st.deadline].filter((x): x is number => x !== null);
    return cands.length ? Math.min(...cands) : null;
  }
  if (s.phase === 'day' && s.day) {
    if (s.day.vote) return s.day.vote.deadline;
    return s.day.speaking?.deadline ?? null;
  }
  return null;
}

