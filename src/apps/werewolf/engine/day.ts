import { kill } from './deaths';
import { roleName } from './roles';
import { pick, type Rng } from './rng';
import type { GameState, SpeakingState, VoteKind, VoteState } from './types';
import { alive, fail, hasPower, holders, log, maybeSeat, name, seat, uid } from './util';
import { checkWin } from './win';

// ---------- speaking ----------

export function startSpeaking(s: GameState, kind: 'intro' | 'debate', auto: boolean, now: number) {
  const d = requireDay(s);
  if (d.stage === 'dawn' && s.pending.length) fail('Còn việc cần xử lý trước (Thợ Săn / Đội Trưởng...).');
  const order = orderFromCaptain(s);
  const dur = kind === 'intro' ? s.settings.introSeconds : s.settings.debateSeconds;
  d.stage = 'discussion';
  d.vote = null;
  d.speaking = {
    kind,
    auto,
    order,
    idx: 0,
    current: order[0] ?? null,
    deadline: auto && order.length ? now + dur * 1000 : null,
    pausedRemaining: null,
    durationSec: dur,
  };
  log(s, 'public', kind === 'intro' ? 'Bắt đầu vòng tự giới thiệu.' : 'Bắt đầu tranh luận.', now);
}

function orderFromCaptain(s: GameState): number[] {
  const live = alive(s);
  const ci = s.captain !== null ? live.findIndex((p) => p.id === s.captain) : -1;
  if (ci < 0) return live.map((p) => p.id);
  // start with the player after the captain, captain speaks last
  return [...live.slice(ci + 1), ...live.slice(0, ci + 1)].map((p) => p.id);
}

export function speakerStart(s: GameState, now: number) {
  const sp = requireSpeaking(s);
  if (sp.current === null) fail('Chưa chọn người nói.');
  sp.deadline = now + sp.durationSec * 1000;
  sp.pausedRemaining = null;
  sp.finished = false;
}

/**
 * The current speaker ends their turn early ("Nói xong" on their phone).
 * Defense: straight to the live-or-die vote. Auto: the next speaker starts. Manual: the clock
 * stops and the GM is told, so they still decide who speaks next.
 */
export function speakerDone(s: GameState, seatId: number, now: number) {
  const d = requireDay(s);
  const sp = requireSpeaking(s);
  if (sp.current !== seatId) fail('Chưa đến lượt bạn nói.');
  if (sp.kind === 'defense') {
    if (d.stage !== 'defense' || d.accused === null) fail('Không có ai đang biện hộ.');
    log(s, 'public', `${name(s, seatId)} kết thúc biện hộ.`, now);
    startVote(s, 'confirm', now, [d.accused], 1);
    return;
  }
  if (sp.auto) {
    speakerNext(s, now);
    return;
  }
  if (sp.finished) return;
  sp.finished = true;
  sp.deadline = null;
  sp.pausedRemaining = null;
}

export function speakerNext(s: GameState, now: number, pickSeat?: number | null) {
  const sp = requireSpeaking(s);
  if (pickSeat !== undefined && pickSeat !== null) {
    const p = seat(s, pickSeat);
    if (!p.alive && sp.kind !== 'defense') fail('Người này đã chết.');
    sp.current = pickSeat;
    const i = sp.order.indexOf(pickSeat);
    if (i >= 0) sp.idx = i;
  } else {
    sp.idx += 1;
    sp.current = sp.order[sp.idx] ?? null;
  }
  sp.pausedRemaining = null;
  sp.finished = false;
  sp.deadline = sp.current !== null && sp.auto ? now + sp.durationSec * 1000 : null;
  if (sp.current === null) log(s, 'public', 'Mọi người đã nói xong.', now);
}

export function timerPause(s: GameState, now: number) {
  const t = activeTimer(s);
  if (!t || t.deadline === null) fail('Không có đồng hồ đang chạy.');
  t.pausedRemaining = Math.max(0, t.deadline - now);
  t.deadline = null;
}

export function timerResume(s: GameState, now: number) {
  const t = activeTimer(s);
  if (!t || t.pausedRemaining === null) fail('Đồng hồ không bị tạm dừng.');
  t.deadline = now + t.pausedRemaining;
  t.pausedRemaining = null;
}

export function timerAdd(s: GameState, sec: number) {
  const t = activeTimer(s);
  if (!t) fail('Không có đồng hồ.');
  if (t.deadline !== null) t.deadline += sec * 1000;
  else if (t.pausedRemaining !== null) t.pausedRemaining += sec * 1000;
  else fail('Đồng hồ chưa chạy.');
}

function activeTimer(s: GameState): SpeakingState | VoteState | null {
  const d = s.day;
  if (!d) return null;
  if (d.vote) return d.vote;
  return d.speaking;
}

// ---------- voting ----------

export function eligibleVoters(s: GameState, kind: VoteKind): number[] {
  const d = s.day!;
  return alive(s)
    .filter((p) => !p.idiotRevealed)
    .filter((p) => kind === 'captain' || !d.votersAllowed || d.votersAllowed.includes(p.id))
    .filter((p) => !(kind === 'confirm' && !s.settings.accusedMayVote && p.id === d.accused))
    .map((p) => p.id);
}

export function startVote(s: GameState, kind: VoteKind, now: number, candidates?: number[], round = 1) {
  const d = requireDay(s);
  if (s.pending.length) fail('Còn việc cần xử lý trước (Thợ Săn / Đội Trưởng...).');
  if (kind === 'captain' && !s.settings.captainEnabled) fail('Đội Trưởng đang tắt.');
  if (kind === 'lynch' && d.lynchCount >= 1 + (d.judgeSecondVote ? 1 : 0) && round === 1)
    fail('Hôm nay đã bỏ phiếu treo cổ rồi.');
  const cands = candidates ?? alive(s).map((p) => p.id);
  d.speaking = null;
  d.stage = kind === 'captain' ? 'captain_vote' : kind === 'confirm' ? 'confirm_vote' : 'vote';
  d.vote = {
    kind,
    round,
    candidates: cands,
    ballots: {},
    eligible: [],
    deadline: now + s.settings.voteSeconds * 1000,
    pausedRemaining: null,
    allowBlank: kind === 'lynch' && s.dayNum === 1,
  };
  d.vote.eligible = eligibleVoters(s, kind);
  const label = kind === 'captain' ? 'bầu Đội Trưởng' : kind === 'confirm' ? 'xác nhận treo cổ' : round > 1 ? 'bỏ phiếu lại' : 'bỏ phiếu treo cổ';
  log(s, 'public', `Bắt đầu ${label} (${s.settings.voteSeconds} giây).`, now);
}

export function castVote(s: GameState, voter: number, target: number | 'blank' | 'live' | 'die') {
  const v = s.day?.vote;
  if (!v) fail('Không có cuộc bỏ phiếu nào.');
  if (v.deadline === null && v.pausedRemaining === null) fail('Đã hết giờ bỏ phiếu.');
  if (!v.eligible.includes(voter)) {
    const p = maybeSeat(s, voter);
    if (p?.idiotRevealed) fail('Thằng Ngốc đã mất quyền bỏ phiếu.');
    fail('Bạn không được bỏ phiếu lúc này.');
  }
  if (v.kind === 'confirm') {
    if (target !== 'live' && target !== 'die') fail('Chọn Sống hoặc Chết.');
  } else if (target === 'blank') {
    if (!v.allowBlank) fail('Hôm nay không được bỏ phiếu trắng.');
  } else {
    if (typeof target !== 'number' || !v.candidates.includes(target)) fail('Người này không phải ứng viên.');
  }
  v.ballots[voter] = target;
}

/** Resolve the current vote. Returns nothing; mutates state. */
export function resolveVote(s: GameState, now: number, rng: Rng) {
  const d = requireDay(s);
  const v = d.vote;
  if (!v) fail('Không có cuộc bỏ phiếu nào.');
  const at = `D${s.dayNum}`;
  const ballots: Record<number, number | 'blank' | 'live' | 'die' | 'none'> = {};
  const notVoted: string[] = [];
  for (const id of v.eligible) {
    const b = v.ballots[id];
    ballots[id] = b ?? 'none';
    if (b === undefined) notVoted.push(name(s, id));
  }
  const weight = (id: number) => (v.kind !== 'captain' && s.captain === id ? 2 : 1);
  const tally: Record<string, number> = {};
  let blanks = 0;
  for (const [k, b] of Object.entries(ballots)) {
    const w = weight(Number(k));
    if (b === 'blank' || b === 'none') blanks += w;
    else tally[String(b)] = (tally[String(b)] ?? 0) + w;
  }
  if (v.kind === 'lynch' && s.ravenMark !== null && v.candidates.includes(s.ravenMark) && maybeSeat(s, s.ravenMark)?.alive)
    tally[String(s.ravenMark)] = (tally[String(s.ravenMark)] ?? 0) + 2;

  const record = (result: number | null, note: string) => {
    s.votes.push({ at, kind: v.kind, round: v.round, ballots, tally: { ...tally, blank: blanks }, result, note });
    d.lastResult = note;
    log(s, 'public', note, now);
    if (s.settings.publicVote) {
      const lines = Object.entries(ballots).map(([k, b]) => `${name(s, Number(k))} → ${b === 'none' ? 'không bỏ phiếu' : b === 'blank' ? 'phiếu trắng' : b === 'live' ? 'Sống' : b === 'die' ? 'Chết' : name(s, b as number)}`);
      log(s, 'public', `Chi tiết phiếu: ${lines.join('; ')}.`, now);
    } else {
      log(s, 'gm', `[GM] Chi tiết phiếu: ${JSON.stringify(ballots)}`, now);
    }
  };
  if (notVoted.length) log(s, 'public', `Không bỏ phiếu: ${notVoted.join(', ')}.`, now);
  d.vote = null;

  if (v.kind === 'confirm') {
    // captain double weight applies; tie means the accused lives
    let dieW = 0;
    let liveW = 0;
    for (const [k, b] of Object.entries(ballots)) {
      if (b === 'die') dieW += weight(Number(k));
      if (b === 'live') liveW += weight(Number(k));
    }
    const accused = d.accused!;
    if (dieW > liveW) {
      record(accused, `Kết quả xác nhận: Chết ${dieW} – Sống ${liveW}.`);
      eliminate(s, accused, 'lynch', now, rng);
    } else {
      record(null, `Kết quả xác nhận: Chết ${dieW} – Sống ${liveW}. ${name(s, accused)} được tha.`);
      d.lynchCount += 1;
      d.stage = 'result';
    }
    d.accused = null;
    return;
  }

  const entries = Object.entries(tally).map(([k, n]) => [Number(k), n] as const);
  const top = entries.reduce((m, [, n]) => Math.max(m, n), 0);
  const tied = entries.filter(([, n]) => n === top).map(([k]) => k);

  if (v.kind === 'captain') {
    if (top === 0) {
      const chosen = pick(rng, alive(s)).id;
      record(chosen, `Không ai được bầu — chọn ngẫu nhiên: ${name(s, chosen)} làm Đội Trưởng.`);
      setCaptain(s, chosen, 'ngẫu nhiên', now);
    } else if (tied.length > 1 && v.round === 1) {
      record(null, `Hòa giữa ${tied.map((t) => name(s, t)).join(', ')} — bầu lại.`);
      startVote(s, 'captain', now, tied, 2);
      return;
    } else {
      const chosen = tied.length > 1 ? pick(rng, tied) : tied[0];
      record(chosen, `${name(s, chosen)} được bầu làm Đội Trưởng${tied.length > 1 ? ' (bốc thăm)' : ''}.`);
      setCaptain(s, chosen, 'bầu chọn', now);
    }
    d.stage = 'discussion';
    return;
  }

  // lynch
  if (top === 0 || blanks >= top) {
    record(null, `Phiếu trắng ${blanks} ≥ ${top} — không ai bị treo cổ.`);
    d.lynchCount += 1;
    d.stage = 'result';
    afterLynch(s, now);
    return;
  }
  let target: number | null = null;
  if (tied.length === 1) target = tied[0];
  else {
    const capBallot = s.captain !== null ? ballots[s.captain] : undefined;
    if (typeof capBallot === 'number' && tied.includes(capBallot)) {
      target = capBallot;
      log(s, 'public', `Đội Trưởng phá thế hòa: chọn ${name(s, target)}.`, now);
    } else {
      const goat = holders(s, 'scapegoat').find((p) => hasPower(s, p, 'scapegoat'));
      if (s.settings.tieRule === 'scapegoat' && goat) {
        record(null, `Hòa phiếu — Kẻ Thế Mạng ${goat.name} phải chết thay.`);
        d.lynchCount += 1;
        d.stage = 'result';
        kill(s, goat.id, 'scapegoat', now, () => uid(rng));
        s.pending.push({ id: uid(rng), kind: 'scapegoat_choose', seat: goat.id, deadline: null });
        afterLynch(s, now);
        return;
      }
      if (v.round === 1) {
        record(null, `Hòa phiếu giữa ${tied.map((t) => name(s, t)).join(', ')} — bỏ phiếu lại.`);
        startVote(s, 'lynch', now, tied, 2);
        return;
      }
      record(null, 'Vẫn hòa phiếu — không ai bị treo cổ.');
      d.lynchCount += 1;
      d.stage = 'result';
      afterLynch(s, now);
      return;
    }
  }
  record(target, `${name(s, target)} nhận nhiều phiếu nhất (${tally[String(target)]}).`);
  if (s.settings.houseRuleDefense) {
    d.accused = target;
    d.stage = 'defense';
    d.speaking = {
      kind: 'defense',
      auto: true,
      order: [target],
      idx: 0,
      current: target,
      deadline: now + s.settings.defenseSeconds * 1000,
      pausedRemaining: null,
      durationSec: s.settings.defenseSeconds,
    };
    log(s, 'public', `${name(s, target)} có ${s.settings.defenseSeconds} giây để biện hộ.`, now);
    return;
  }
  eliminate(s, target, 'lynch', now, rng);
}

/** Lynch elimination with Idiot / Servant handling. */
export function eliminate(s: GameState, target: number, cause: 'lynch', now: number, rng: Rng) {
  const d = requireDay(s);
  const p = seat(s, target);
  d.lynchCount += 1;
  d.stage = 'result';
  if (p.role === 'idiot' && hasPower(s, p, 'idiot') && !p.idiotRevealed) {
    p.idiotRevealed = true;
    p.roleRevealed = true;
    log(s, 'public', `${p.name} lật bài: Thằng Ngốc! Được tha nhưng mất quyền bỏ phiếu.`, now);
    afterLynch(s, now);
    return;
  }
  kill(s, target, cause, now, () => uid(rng));
  const servant = holders(s, 'servant').find((q) => hasPower(s, q, 'servant') && !q.lover && q.id !== target);
  if (servant && !s.winner) {
    s.pending.push({ id: uid(rng), kind: 'servant_offer', seat: servant.id, deadline: null, data: { lynched: target } });
  }
  afterLynch(s, now);
}

function afterLynch(s: GameState, now: number) {
  const d = s.day!;
  if (d.judgeSecondVote && d.lynchCount === 1) {
    log(s, 'public', 'Thẩm Phán yêu cầu bỏ phiếu thêm một lần nữa hôm nay!', now);
  }
  checkWin(s, now);
}

export function setCaptain(s: GameState, id: number, how: string, now: number) {
  s.captain = id;
  s.captainHistory.push({ at: `D${s.dayNum}`, seat: id, how });
  log(s, 'public', `${name(s, id)} là Đội Trưởng (${how}).`, now);
}

export function judgeSignal(s: GameState, seatId: number, now: number) {
  const d = requireDay(s);
  const p = seat(s, seatId);
  if (!p.alive || !hasPower(s, p, 'judge')) fail('Bạn không thể dùng năng lực này.');
  if (p.judgeUsed) fail('Bạn đã dùng năng lực này rồi.');
  p.judgeUsed = true;
  d.judgeSecondVote = true;
  log(s, 'gm', `[GM] Thẩm Phán ${p.name} ra hiệu: sẽ có thêm một lượt bỏ phiếu hôm nay.`, now);
}

// ---------- pending decisions ----------

export function resolvePending(
  s: GameState,
  id: string,
  data: { target?: number | null; targets?: number[]; accept?: boolean },
  now: number,
  rng: Rng,
) {
  const i = s.pending.findIndex((p) => p.id === id);
  if (i < 0) fail('Việc này đã được xử lý.');
  const pd = s.pending[i];
  const who = seat(s, pd.seat);
  switch (pd.kind) {
    case 'hunter': {
      const t = data.target;
      if (t === null || t === undefined) fail('Thợ Săn phải chọn người để bắn.');
      const p = seat(s, t);
      if (!p.alive) fail('Người này đã chết.');
      if (t === who.id) fail('Không thể tự bắn mình.');
      s.pending.splice(i, 1);
      log(s, 'public', `Thợ Săn ${who.name} bắn ${p.name}.`, now);
      kill(s, t, 'hunter', now, () => uid(rng));
      break;
    }
    case 'captain_successor': {
      const t = data.target;
      if (t === null || t === undefined) fail('Chọn người kế nhiệm.');
      if (!seat(s, t).alive) fail('Người này đã chết.');
      s.pending.splice(i, 1);
      setCaptain(s, t, `được ${who.name} chỉ định`, now);
      break;
    }
    case 'scapegoat_choose': {
      const t = data.targets ?? [];
      for (const x of t) if (!seat(s, x).alive) fail('Có người đã chết trong danh sách.');
      s.pending.splice(i, 1);
      s.nextDayVoters = t.length ? t : null;
      log(s, 'public', `Kẻ Thế Mạng chọn người được bỏ phiếu ngày mai: ${t.length ? t.map((x) => name(s, x)).join(', ') : 'tất cả'}.`, now);
      break;
    }
    case 'servant_offer': {
      s.pending.splice(i, 1);
      const lynched = pd.data?.lynched;
      if (data.accept && lynched !== undefined) {
        const dead = seat(s, lynched);
        const newRole = dead.role;
        log(s, 'public', `Người Hầu Tận Tụy ${who.name} lộ diện và nhận lấy vai trò của ${dead.name}.`, now);
        who.roleRevealed = true;
        if (newRole) {
          who.role = newRole;
          who.wolfSide = dead.wolfSide;
          if (newRole === 'witch') {
            who.witchHeal = true;
            who.witchPoison = true;
          }
          if (newRole === 'elder') who.elderLives = 2;
        }
        log(s, 'gm', `[GM] ${who.name} trở thành ${roleName(newRole)}.`, now);
      }
      break;
    }
  }
  checkWin(s, now);
}

// ---------- helpers ----------

function requireDay(s: GameState) {
  if (s.phase !== 'day' || !s.day) fail('Chỉ thực hiện được vào ban ngày.');
  return s.day;
}

function requireSpeaking(s: GameState): SpeakingState {
  const d = requireDay(s);
  if (!d.speaking) fail('Chưa bắt đầu lượt nói.');
  return d.speaking;
}
