import { kill } from './deaths';
import { ROLES, roleName } from './roles';
import { pick, randInt, type Rng } from './rng';
import type { GameState, NightActions, NightStep, RoleId, Seat, StepKey } from './types';
import { alive, aliveNeighbours, fail, hasPower, holders, log, maybeSeat, name, note, seat, seatsAfter, uid } from './util';
import { checkWin } from './win';

export interface Check {
  errors: string[];
  warnings: string[];
}

const INFO_STEPS: StepKey[] = ['lovers', 'sisters', 'brothers', 'charmed'];

export const STEP_LABEL: Record<StepKey, string> = {
  identify: 'Nhận diện vai trò',
  thief: 'Kẻ Trộm',
  wolf_hound: 'Chó Sói',
  cupid: 'Thần Tình Yêu',
  lovers: 'Cặp Đôi',
  wild_child: 'Đứa Trẻ Hoang',
  actor: 'Diễn Viên',
  guard: 'Bảo Vệ',
  seer: 'Tiên Tri',
  fox: 'Cáo',
  sisters: 'Hai Chị Em',
  brothers: 'Ba Anh Em',
  raven: 'Quạ',
  wolves: 'Bầy Sói',
  cursed: 'Sói Cha Nguyền',
  big_bad_wolf: 'Sói Hắc Ám',
  white_werewolf: 'Sói Trắng',
  witch: 'Phù Thủy',
  piper: 'Người Thổi Sáo',
  charmed: 'Những người bị mê hoặc',
};

/** Read-aloud script for the GM (Vietnamese). */
export const STEP_SCRIPT: Record<StepKey, { wake: string; sleep: string }> = {
  identify: { wake: 'Lần lượt gọi từng vai: "<Vai> hãy giơ tay." Chạm vào người giơ tay.', sleep: 'Mọi người hạ tay xuống.' },
  thief: { wake: 'Kẻ Trộm hãy thức dậy. Bạn có muốn đổi bài với một trong hai lá thừa không?', sleep: 'Kẻ Trộm hãy đi ngủ.' },
  wolf_hound: { wake: 'Chó Sói hãy thức dậy. Bạn chọn theo phe Dân hay phe Sói?', sleep: 'Chó Sói hãy đi ngủ.' },
  cupid: { wake: 'Thần Tình Yêu hãy thức dậy và chọn hai người sẽ yêu nhau.', sleep: 'Thần Tình Yêu hãy đi ngủ.' },
  lovers: { wake: 'Tôi sẽ chạm vào hai người đang yêu nhau. Hai bạn hãy mở mắt và nhìn nhau.', sleep: 'Cặp đôi hãy đi ngủ.' },
  wild_child: { wake: 'Đứa Trẻ Hoang hãy thức dậy và chọn hình mẫu của mình.', sleep: 'Đứa Trẻ Hoang hãy đi ngủ.' },
  actor: { wake: 'Diễn Viên hãy thức dậy và chọn một lá bài để diễn đêm nay.', sleep: 'Diễn Viên hãy đi ngủ.' },
  guard: { wake: 'Bảo Vệ hãy thức dậy. Đêm nay bạn muốn bảo vệ ai?', sleep: 'Bảo Vệ hãy đi ngủ.' },
  seer: { wake: 'Tiên Tri hãy thức dậy. Bạn muốn xem vai trò của ai?', sleep: 'Tiên Tri hãy đi ngủ.' },
  fox: { wake: 'Cáo hãy thức dậy. Hãy chỉ vào người ở giữa nhóm ba người bạn muốn đánh hơi.', sleep: 'Cáo hãy đi ngủ.' },
  sisters: { wake: 'Hai Chị Em hãy thức dậy và nhìn nhau.', sleep: 'Hai Chị Em hãy đi ngủ.' },
  brothers: { wake: 'Ba Anh Em hãy thức dậy và nhìn nhau.', sleep: 'Ba Anh Em hãy đi ngủ.' },
  raven: { wake: 'Quạ hãy thức dậy. Bạn muốn đánh dấu ai?', sleep: 'Quạ hãy đi ngủ.' },
  wolves: { wake: 'Bầy Sói hãy thức dậy và thống nhất chọn nạn nhân.', sleep: 'Bầy Sói hãy đi ngủ.' },
  cursed: { wake: 'Sói Cha Nguyền, bạn có muốn biến nạn nhân thành sói không?', sleep: 'Sói Cha Nguyền hãy đi ngủ.' },
  big_bad_wolf: { wake: 'Sói Hắc Ám hãy thức dậy và chọn thêm một nạn nhân.', sleep: 'Sói Hắc Ám hãy đi ngủ.' },
  white_werewolf: { wake: 'Sói Trắng hãy thức dậy. Bạn có muốn giết một con sói không?', sleep: 'Sói Trắng hãy đi ngủ.' },
  witch: { wake: 'Phù Thủy hãy thức dậy. Đây là nạn nhân đêm nay. Bạn có muốn cứu? Có muốn dùng bình độc?', sleep: 'Phù Thủy hãy đi ngủ.' },
  piper: { wake: 'Người Thổi Sáo hãy thức dậy và chọn hai người để mê hoặc.', sleep: 'Người Thổi Sáo hãy đi ngủ.' },
  charmed: { wake: 'Tôi sẽ chạm vào những người bị mê hoặc. Các bạn hãy mở mắt và nhìn nhau.', sleep: 'Những người bị mê hoặc hãy đi ngủ.' },
};

function inDeck(s: GameState, r: RoleId): boolean {
  return (s.deck[r] ?? 0) > 0;
}

function anyWolfInDeck(s: GameState): boolean {
  return (['werewolf', 'big_bad_wolf', 'cursed_father', 'white_werewolf'] as RoleId[]).some((r) => inDeck(s, r));
}

/** Ordered night plan. Based on the deck (not alive seats) so the order reveals nothing. */
export function nightPlan(s: GameState, n: number): StepKey[] {
  const steps: StepKey[] = [];
  const first = n === 1;
  if (first && s.settings.dealMode === 'physical') steps.push('identify');
  if (first && inDeck(s, 'thief') && s.settings.dealMode === 'app') steps.push('thief');
  if (first && inDeck(s, 'wolf_hound')) steps.push('wolf_hound');
  if (first && inDeck(s, 'cupid')) steps.push('cupid', 'lovers');
  if (first && inDeck(s, 'wild_child')) steps.push('wild_child');
  if (inDeck(s, 'actor')) steps.push('actor');
  if (inDeck(s, 'guard')) steps.push('guard');
  if (inDeck(s, 'seer')) steps.push('seer');
  if (inDeck(s, 'fox')) steps.push('fox');
  if (first && inDeck(s, 'sisters')) steps.push('sisters');
  if (first && inDeck(s, 'brothers')) steps.push('brothers');
  if (inDeck(s, 'raven')) steps.push('raven');
  if (anyWolfInDeck(s)) steps.push('wolves');
  if (inDeck(s, 'cursed_father')) steps.push('cursed');
  if (inDeck(s, 'big_bad_wolf')) steps.push('big_bad_wolf');
  if (inDeck(s, 'white_werewolf') && n % 2 === 0) steps.push('white_werewolf');
  if (inDeck(s, 'witch')) steps.push('witch');
  if (inDeck(s, 'piper')) steps.push('piper', 'charmed');
  return steps;
}

export function wolves(s: GameState): Seat[] {
  return alive(s).filter((p) => p.wolfSide);
}

/** Seats that act during this step (alive & able). Empty → decoy step. */
export function stepActors(s: GameState, key: StepKey): number[] {
  const one = (r: RoleId) => holders(s, r).filter((p) => hasPower(s, p, r)).map((p) => p.id);
  const n = s.nightNum;
  switch (key) {
    case 'identify':
      return [];
    case 'thief':
    case 'wolf_hound':
    case 'cupid':
    case 'wild_child':
      return holders(s, key).map((p) => p.id);
    case 'lovers':
      return alive(s).filter((p) => p.lover).map((p) => p.id);
    case 'actor':
      return one('actor').filter((id) => remainingActorCards(s, seat(s, id)).length > 0);
    case 'guard':
    case 'seer':
    case 'raven':
      return one(key);
    case 'fox':
      return one('fox').filter((id) => !seat(s, id).foxPowerLost);
    case 'sisters':
    case 'brothers':
      return holders(s, key).map((p) => p.id);
    case 'wolves':
      return wolves(s).map((p) => p.id);
    case 'cursed': {
      const w = s.night?.actions.wolves?.target;
      return holders(s, 'cursed_father')
        .filter((p) => !p.cursedUsed && w !== null && w !== undefined)
        .map((p) => p.id);
    }
    case 'big_bad_wolf':
      return s.firstKillDone ? [] : holders(s, 'big_bad_wolf').map((p) => p.id);
    case 'white_werewolf':
      return n % 2 === 0 ? holders(s, 'white_werewolf').map((p) => p.id) : [];
    case 'witch':
      return one('witch').filter((id) => {
        const w = seat(s, id);
        return w.witchHeal || w.witchPoison;
      });
    case 'piper':
      return holders(s, 'piper').map((p) => p.id);
    case 'charmed':
      return alive(s).filter((p) => p.charmed).map((p) => p.id);
  }
}

export function remainingActorCards(s: GameState, p: Seat): RoleId[] {
  return s.settings.actorCards.filter((c) => !(p.actorUsed ?? []).includes(c));
}

/** Victims shown to the witch (wolf attacks of this night). */
export function witchVictims(s: GameState): number[] {
  const a = s.night?.actions;
  if (!a) return [];
  const v: number[] = [];
  const w = a.wolves?.target;
  if (w !== null && w !== undefined && !a.cursed?.infect) v.push(w);
  const b = a.big_bad_wolf?.target;
  if (b !== null && b !== undefined) v.push(b);
  const x = a.white_werewolf?.target;
  if (x !== null && x !== undefined) v.push(x);
  return Array.from(new Set(v));
}

export function startNight(s: GameState, now: number, rng: Rng) {
  s.nightNum += 1;
  s.phase = 'night';
  s.day = null;
  s.ravenMark = null;
  s.peekAlert = null;
  const keys = nightPlan(s, s.nightNum);
  s.night = {
    n: s.nightNum,
    idx: -1,
    actions: {},
    results: [],
    steps: keys.map((key) => ({
      key,
      role: (ROLES as Record<string, unknown>)[key] ? (key as RoleId) : null,
      actors: [],
      startedAt: null,
      minEnd: null,
      endAt: null,
      deadline: null,
      done: false,
    })),
  };
  log(s, 'public', `Đêm ${s.nightNum} buông xuống. Mọi người nhắm mắt.`, now);
  advanceStep(s, now, rng);
}

export function currentStep(s: GameState): NightStep | null {
  if (!s.night || s.night.idx < 0) return null;
  return s.night.steps[s.night.idx] ?? null;
}

function startStep(s: GameState, st: NightStep, now: number, rng: Rng) {
  st.actors = stepActors(s, st.key);
  st.startedAt = now;
  if (s.settings.nightMode === 'auto') {
    const max = Math.max(10, s.settings.nightStepSeconds) * 1000;
    st.deadline = now + max;
    st.minEnd = now + randInt(rng, 6000, Math.min(12000, max - 2000));
    if (st.actors.length === 0 || INFO_STEPS.includes(st.key)) {
      // decoy or info-only: random but similar duration
      st.endAt = now + randInt(rng, 7000, Math.min(16000, max));
    } else {
      st.endAt = null;
    }
  }
}

/** Move to the next step (or resolve dawn when done). */
export function advanceStep(s: GameState, now: number, rng: Rng) {
  const night = s.night!;
  night.idx += 1;
  while (night.idx < night.steps.length) {
    const st = night.steps[night.idx];
    startStep(s, st, now, rng);
    return;
  }
  resolveDawn(s, now, rng);
}

// ---------- validation ----------

function aliveTarget(s: GameState, id: number | null | undefined, c: Check, label = 'Mục tiêu') {
  if (id === null || id === undefined) return;
  const p = maybeSeat(s, id);
  if (!p) c.errors.push(`${label} không hợp lệ.`);
  else if (!p.alive) c.errors.push(`${label} (${p.name}) đã chết.`);
}

export function validateStep(s: GameState, key: StepKey, data: Record<string, unknown>, actorSeat: number | null): Check {
  const c: Check = { errors: [], warnings: [] };
  const a = s.night!.actions;
  const st = currentStep(s);
  const actor = actorSeat !== null ? maybeSeat(s, actorSeat) : undefined;
  if (!st || st.key !== key) {
    c.errors.push('Không phải lượt của bước này.');
    return c;
  }
  switch (key) {
    case 'identify': {
      const m = (data.identify ?? {}) as Record<string, number[]>;
      const used = new Set<number>();
      for (const [r, ids] of Object.entries(m)) {
        const max = s.deck[r as RoleId] ?? 0;
        if (ids.length > max) c.errors.push(`${roleName(r as RoleId)}: chọn ${ids.length} người nhưng bộ bài chỉ có ${max}.`);
        for (const id of ids) {
          if (used.has(id)) c.errors.push(`${name(s, id)} được gán nhiều vai.`);
          used.add(id);
        }
      }
      const unassigned = s.seats.length - used.size;
      if (unassigned > 0) c.warnings.push(`${unassigned} người chưa được nhận diện — sẽ được coi là Dân Làng.`);
      break;
    }
    case 'thief': {
      const take = data.take as 0 | 1 | null;
      const both = s.centerCards.every((r) => ROLES[r].wolfSide);
      if ((take === null || take === undefined) && both) c.errors.push('Cả hai lá đều là sói — Kẻ Trộm bắt buộc phải lấy một lá.');
      if (take !== null && take !== undefined && take !== 0 && take !== 1) c.errors.push('Lựa chọn không hợp lệ.');
      break;
    }
    case 'wolf_hound':
      if (data.side !== 'wolf' && data.side !== 'village') c.errors.push('Chọn phe Dân hoặc phe Sói.');
      break;
    case 'cupid': {
      const l = data.lovers as number[] | undefined;
      if (!l || l.length !== 2) c.errors.push('Chọn đúng 2 người.');
      else if (l[0] === l[1]) c.errors.push('Hai người phải khác nhau.');
      else l.forEach((id) => aliveTarget(s, id, c));
      break;
    }
    case 'wild_child': {
      const m = data.model as number | undefined;
      if (m === undefined || m === null) c.errors.push('Chọn hình mẫu.');
      else if (st.actors.includes(m)) c.errors.push('Không thể chọn chính mình.');
      aliveTarget(s, m, c);
      break;
    }
    case 'actor': {
      const card = data.card as RoleId | undefined;
      const holder = actor ?? (st.actors[0] !== undefined ? seat(s, st.actors[0]) : undefined);
      if (!card) c.errors.push('Chọn một lá bài.');
      else if (holder && !remainingActorCards(s, holder).includes(card)) c.errors.push('Lá bài này đã được dùng.');
      if (card === 'guard' && data.target !== undefined && data.target === holder?.guardLast)
        c.errors.push('Không thể bảo vệ cùng một người hai đêm liên tiếp.');
      aliveTarget(s, data.target as number | undefined, c);
      break;
    }
    case 'guard': {
      const t = data.target as number | null;
      const g = st.actors[0] !== undefined ? seat(s, st.actors[0]) : undefined;
      if (t !== null && t !== undefined && g && g.guardLast === t) c.errors.push('Không thể bảo vệ cùng một người hai đêm liên tiếp.');
      aliveTarget(s, t, c);
      if (t === null || t === undefined) c.warnings.push('Bảo Vệ không bảo vệ ai đêm nay.');
      break;
    }
    case 'seer':
    case 'fox': {
      const t = data.target as number | undefined;
      if (t === undefined || t === null) c.errors.push('Chọn một người.');
      aliveTarget(s, t, c);
      if (key === 'seer' && st.actors.includes(t as number)) c.warnings.push('Tiên Tri đang xem chính mình.');
      break;
    }
    case 'raven':
      aliveTarget(s, data.target as number | null, c);
      break;
    case 'wolves': {
      const t = data.target as number | null;
      if (t === null || t === undefined) c.warnings.push('Bầy sói không cắn ai đêm nay.');
      else {
        aliveTarget(s, t, c);
        if (maybeSeat(s, t)?.wolfSide) c.errors.push('Bầy sói không thể cắn đồng loại.');
      }
      break;
    }
    case 'cursed':
      if (typeof data.infect !== 'boolean') c.errors.push('Chọn có hoặc không.');
      break;
    case 'big_bad_wolf': {
      const t = data.target as number | null;
      aliveTarget(s, t, c);
      if (t !== null && t !== undefined && maybeSeat(s, t)?.wolfSide) c.errors.push('Không thể cắn đồng loại.');
      if (t !== null && t !== undefined && t === a.wolves?.target) c.errors.push('Người này đã là nạn nhân của bầy sói.');
      break;
    }
    case 'white_werewolf': {
      const t = data.target as number | null;
      aliveTarget(s, t, c);
      if (t !== null && t !== undefined) {
        const p = maybeSeat(s, t);
        if (p && !p.wolfSide) c.errors.push('Sói Trắng chỉ được giết một con sói.');
        if (st.actors.includes(t)) c.errors.push('Không thể tự giết mình.');
      }
      break;
    }
    case 'witch': {
      const w = st.actors[0] !== undefined ? seat(s, st.actors[0]) : undefined;
      const heal = data.heal as number | null;
      const poison = data.poison as number | null;
      const victims = witchVictims(s);
      if (heal !== null && heal !== undefined) {
        if (w && !w.witchHeal) c.errors.push('Bình cứu đã được dùng.');
        if (!victims.includes(heal)) c.errors.push('Chỉ có thể cứu nạn nhân của đêm nay.');
      }
      if (poison !== null && poison !== undefined) {
        if (w && !w.witchPoison) c.errors.push('Bình độc đã được dùng.');
        aliveTarget(s, poison, c);
        if (heal === poison) c.errors.push('Không thể vừa cứu vừa đầu độc cùng một người.');
      }
      break;
    }
    case 'piper': {
      const t = (data.targets as number[] | undefined) ?? [];
      const candidates = alive(s).filter((p) => p.role !== 'piper' && !p.charmed);
      const need = Math.min(2, candidates.length);
      if (t.length !== need) c.errors.push(`Chọn đúng ${need} người.`);
      if (new Set(t).size !== t.length) c.errors.push('Không chọn trùng.');
      t.forEach((id) => {
        aliveTarget(s, id, c);
        const p = maybeSeat(s, id);
        if (p?.charmed) c.errors.push(`${p.name} đã bị mê hoặc rồi.`);
        if (p?.role === 'piper') c.errors.push('Không thể mê hoặc chính mình.');
      });
      break;
    }
    case 'lovers':
    case 'sisters':
    case 'brothers':
    case 'charmed':
      break;
  }
  if (st.actors.length === 0 && !['identify', ...INFO_STEPS].includes(key) && s.settings.dealMode === 'app') {
    c.warnings.push('Không có ai thực hiện bước này (đã chết hoặc không có trong ván) — gọi cho có để giữ bí mật.');
  }
  return c;
}

// ---------- apply ----------

export function applyStep(s: GameState, key: StepKey, data: Record<string, unknown>, now: number) {
  const night = s.night!;
  const a: NightActions = night.actions;
  const st = currentStep(s)!;
  const actorId = st.actors[0];
  const actor = actorId !== undefined ? seat(s, actorId) : undefined;
  switch (key) {
    case 'identify': {
      const m = (data.identify ?? {}) as Record<string, number[]>;
      a.identify = m;
      for (const p of s.seats) {
        p.role = null;
      }
      for (const [r, ids] of Object.entries(m)) for (const id of ids) assignRole(seat(s, id), r as RoleId);
      for (const p of s.seats) if (!p.role) assignRole(p, 'villager');
      log(s, 'gm', '[GM] Đã nhận diện vai trò cho mọi người.', now);
      // actors for the remaining steps are computed when they start
      break;
    }
    case 'thief': {
      const take = data.take as 0 | 1 | null;
      a.thief = { take: take ?? null };
      if (actor && take !== null && take !== undefined) {
        const card = s.centerCards[take];
        s.centerCards[take] = 'thief';
        assignRole(actor, card);
        note(s, actor.id, `Bạn đã đổi bài và trở thành ${roleName(card)}.`);
        log(s, 'gm', `[GM] Kẻ Trộm ${actor.name} lấy lá ${roleName(card)}.`, now);
      } else if (actor) {
        note(s, actor.id, 'Bạn giữ nguyên vai Kẻ Trộm (Dân Làng).');
      }
      break;
    }
    case 'wolf_hound': {
      const side = data.side as 'wolf' | 'village';
      a.wolf_hound = { side };
      if (actor) {
        actor.houndChoice = side;
        actor.wolfSide = side === 'wolf';
        note(s, actor.id, side === 'wolf' ? 'Bạn đã chọn phe Sói.' : 'Bạn đã chọn phe Dân.');
        log(s, 'gm', `[GM] Chó Sói ${actor.name} chọn ${side === 'wolf' ? 'phe Sói' : 'phe Dân'}.`, now);
      }
      break;
    }
    case 'cupid': {
      const [x, y] = data.lovers as [number, number];
      a.cupid = { lovers: [x, y] };
      const px = seat(s, x);
      const py = seat(s, y);
      px.lover = true;
      py.lover = true;
      s.loversHistory.push({ at: `N${s.nightNum}`, seats: [x, y] });
      note(s, x, `Bạn đang yêu ${py.name}. Nếu một người chết, người kia chết theo.`);
      note(s, y, `Bạn đang yêu ${px.name}. Nếu một người chết, người kia chết theo.`);
      log(s, 'gm', `[GM] Thần Tình Yêu ghép đôi ${px.name} ♥ ${py.name}.`, now);
      break;
    }
    case 'wild_child': {
      const m = data.model as number;
      a.wild_child = { model: m };
      if (actor) {
        actor.wildModel = m;
        note(s, actor.id, `Hình mẫu của bạn là ${name(s, m)}.`);
        log(s, 'gm', `[GM] Đứa Trẻ Hoang ${actor.name} chọn hình mẫu ${name(s, m)}.`, now);
      }
      break;
    }
    case 'actor': {
      const card = data.card as RoleId;
      const target = data.target as number | undefined;
      a.actor = { card, target };
      if (actor) {
        actor.actorUsed = [...(actor.actorUsed ?? []), card];
        log(s, 'gm', `[GM] Diễn Viên ${actor.name} diễn vai ${roleName(card)}${target !== undefined ? ` → ${name(s, target)}` : ''}.`, now);
        if (card === 'seer' && target !== undefined) note(s, actor.id, `(Diễn Tiên Tri) ${name(s, target)} là ${roleName(seat(s, target).role)}.`);
        if (card === 'fox' && target !== undefined) note(s, actor.id, `(Diễn Cáo) ${foxSniff(s, target) ? 'Có sói' : 'Không có sói'} quanh ${name(s, target)}.`);
        if (card === 'raven' && target !== undefined) s.ravenMark = target;
        if (card === 'guard') actor.guardLast = target ?? null;
      }
      break;
    }
    case 'guard': {
      const t = (data.target as number | null) ?? null;
      a.guard = { target: t };
      if (actor) actor.guardLast = t;
      log(s, 'gm', `[GM] Bảo Vệ bảo vệ ${t === null ? 'không ai' : name(s, t)}.`, now);
      break;
    }
    case 'seer': {
      const t = data.target as number;
      a.seer = { target: t };
      const r = seat(s, t).role;
      if (actor) note(s, actor.id, `${name(s, t)} là ${roleName(r)}.`);
      log(s, 'gm', `[GM] Tiên Tri xem ${name(s, t)} (${roleName(r)}).`, now);
      break;
    }
    case 'fox': {
      const t = data.target as number;
      a.fox = { target: t };
      const found = foxSniff(s, t);
      if (actor) {
        note(s, actor.id, found ? `Có ít nhất một con sói quanh ${name(s, t)}.` : `Không có sói quanh ${name(s, t)} — bạn mất năng lực.`);
        if (!found) actor.foxPowerLost = true;
      }
      log(s, 'gm', `[GM] Cáo đánh hơi quanh ${name(s, t)}: ${found ? 'có sói' : 'không có sói'}.`, now);
      break;
    }
    case 'raven': {
      const t = (data.target as number | null) ?? null;
      a.raven = { target: t };
      s.ravenMark = t;
      log(s, 'gm', `[GM] Quạ đánh dấu ${t === null ? 'không ai' : name(s, t)}.`, now);
      break;
    }
    case 'wolves': {
      const t = (data.target as number | null) ?? null;
      a.wolves = { target: t };
      log(s, 'gm', `[GM] Bầy sói chọn cắn ${t === null ? 'không ai' : name(s, t)}.`, now);
      break;
    }
    case 'cursed': {
      const infect = data.infect === true;
      a.cursed = { infect };
      log(s, 'gm', `[GM] Sói Cha Nguyền ${infect ? 'lây nhiễm nạn nhân' : 'không lây nhiễm'}.`, now);
      break;
    }
    case 'big_bad_wolf': {
      const t = (data.target as number | null) ?? null;
      a.big_bad_wolf = { target: t };
      log(s, 'gm', `[GM] Sói Hắc Ám cắn thêm ${t === null ? 'không ai' : name(s, t)}.`, now);
      break;
    }
    case 'white_werewolf': {
      const t = (data.target as number | null) ?? null;
      a.white_werewolf = { target: t };
      log(s, 'gm', `[GM] Sói Trắng ${t === null ? 'không giết ai' : `giết ${name(s, t)}`}.`, now);
      break;
    }
    case 'witch': {
      const heal = (data.heal as number | null) ?? null;
      const poison = (data.poison as number | null) ?? null;
      a.witch = { heal, poison };
      if (actor) {
        if (heal !== null) actor.witchHeal = false;
        if (poison !== null) actor.witchPoison = false;
      }
      log(s, 'gm', `[GM] Phù Thủy: cứu ${heal === null ? '—' : name(s, heal)}, độc ${poison === null ? '—' : name(s, poison)}.`, now);
      break;
    }
    case 'piper': {
      const t = (data.targets as number[]) ?? [];
      a.piper = { targets: t };
      for (const id of t) {
        seat(s, id).charmed = true;
        note(s, id, 'Bạn đã bị Người Thổi Sáo mê hoặc.');
      }
      const all = alive(s).filter((p) => p.charmed);
      for (const p of all) note(s, p.id, `Những người bị mê hoặc: ${all.map((q) => q.name).join(', ')}.`);
      log(s, 'gm', `[GM] Người Thổi Sáo mê hoặc ${t.map((id) => name(s, id)).join(', ')}.`, now);
      break;
    }
    case 'lovers':
    case 'sisters':
    case 'brothers':
    case 'charmed':
      break;
  }
}

export function assignRole(p: Seat, r: RoleId) {
  p.role = r;
  if (p.originalRole === null || p.originalRole === undefined) p.originalRole = r;
  p.wolfSide = ROLES[r].wolfSide || !!p.infected;
  if (r === 'witch') {
    p.witchHeal = true;
    p.witchPoison = true;
  }
  if (r === 'elder') p.elderLives = 2;
  if (r === 'guard') p.guardLast = null;
}

export function foxSniff(s: GameState, center: number): boolean {
  const { left, right } = aliveNeighbours(s, center);
  const group = [maybeSeat(s, center), left, right].filter(Boolean) as Seat[];
  return group.some((p) => p.wolfSide);
}

// ---------- auto mode helpers ----------

/** A wolf casts a vote for the night victim (auto mode). */
export function wolfVote(s: GameState, wolf: number, target: number | null, now: number) {
  const st = currentStep(s);
  if (!st || st.key !== 'wolves') fail('Không phải lượt của bầy sói.');
  if (!st.actors.includes(wolf)) fail('Bạn không thức dậy lúc này.');
  if (st.done) fail('Bầy sói đã chốt nạn nhân.');
  if (target !== null) {
    const p = seat(s, target);
    if (!p.alive) fail('Người này đã chết.');
    if (p.wolfSide) fail('Không thể cắn đồng loại.');
  }
  const a = s.night!.actions;
  a.wolfVotes = { ...(a.wolfVotes ?? {}), [wolf]: target };
  const votes = st.actors.map((id) => a.wolfVotes![id]);
  const allSame = votes.every((v) => v !== undefined && v === votes[0]);
  if (allSame) {
    applyStep(s, 'wolves', { target: votes[0] ?? null }, now);
    markDone(s, now);
  }
}

export function wolfMajority(s: GameState): number | null {
  const votes = Object.values(s.night?.actions.wolfVotes ?? {});
  const tally = new Map<number, number>();
  for (const v of votes) if (v !== null && v !== undefined) tally.set(v, (tally.get(v) ?? 0) + 1);
  let best: number | null = null;
  let top = 0;
  let tie = false;
  for (const [k, n] of tally) {
    if (n > top) {
      top = n;
      best = k;
      tie = false;
    } else if (n === top) tie = true;
  }
  return tie ? null : best;
}

export function littleGirlPeek(s: GameState, seatId: number, now: number, rng: Rng) {
  const st = currentStep(s);
  const p = seat(s, seatId);
  if (!hasPower(s, p, 'little_girl') || !p.alive) fail('Bạn không thể hé mắt.');
  if (!st || st.key !== 'wolves') fail('Chỉ có thể hé mắt khi bầy sói thức dậy.');
  const a = s.night!.actions;
  if (a.littleGirl?.peeked) fail('Bạn đã hé mắt đêm nay rồi.');
  const pack = wolves(s);
  const saw = pack.length ? pick(rng, pack) : undefined;
  const caught = rng() < s.settings.littleGirlCaughtChance;
  a.littleGirl = { peeked: true, sawWolf: saw?.id, caught };
  note(s, p.id, saw ? `Bạn hé mắt và thấy ${saw.name} là sói.` : 'Bạn hé mắt nhưng không thấy gì.');
  s.peekAlert = { at: `N${s.nightNum}`, caughtName: caught ? p.name : undefined };
  log(s, 'gm', `[GM] Cô Bé ${p.name} hé mắt, thấy ${saw?.name ?? 'không ai'}${caught ? ' — và bị phát hiện!' : ''}.`, now);
}

export function markDone(s: GameState, now: number) {
  const st = currentStep(s)!;
  st.done = true;
  if (s.settings.nightMode === 'auto') st.endAt = Math.max(now, st.minEnd ?? now);
}

/** Auto mode: finalise a step that timed out (skip action, majority for wolves). */
export function finalizeTimedOut(s: GameState, now: number) {
  const st = currentStep(s)!;
  if (st.done) return;
  if (st.key === 'wolves' && st.actors.length) {
    applyStep(s, 'wolves', { target: wolfMajority(s) }, now);
  } else if (st.key === 'thief' && st.actors.length && s.centerCards.every((r) => ROLES[r].wolfSide)) {
    applyStep(s, 'thief', { take: 0 }, now);
  } else if (st.actors.length && !INFO_STEPS.includes(st.key)) {
    log(s, 'gm', `[GM] ${STEP_LABEL[st.key]}: hết giờ, bỏ qua hành động.`, now);
  }
  st.done = true;
}

// ---------- dawn ----------

export function resolveDawn(s: GameState, now: number, rng: Rng) {
  const night = s.night!;
  const a = night.actions;
  const rid = () => uid(rng);
  const announcements: string[] = [];
  const startLog = s.log.length;

  // Knight's rust from the previous night.
  if (s.pendingKnightRust !== null) {
    const w = maybeSeat(s, s.pendingKnightRust);
    s.pendingKnightRust = null;
    if (w?.alive) kill(s, w.id, 'knight_rust', now, rid);
  }

  const guarded = new Set<number>();
  if (a.guard?.target !== null && a.guard?.target !== undefined) guarded.add(a.guard.target);
  if (a.actor?.card === 'guard' && a.actor.target !== undefined) guarded.add(a.actor.target);
  const healed = a.witch?.heal ?? null;

  const attacks: { target: number; cause: 'wolves' | 'big_bad_wolf' | 'white_werewolf' }[] = [];
  if (a.wolves?.target !== null && a.wolves?.target !== undefined) attacks.push({ target: a.wolves.target, cause: 'wolves' });
  if (a.big_bad_wolf?.target !== null && a.big_bad_wolf?.target !== undefined) attacks.push({ target: a.big_bad_wolf.target, cause: 'big_bad_wolf' });
  if (a.white_werewolf?.target !== null && a.white_werewolf?.target !== undefined) attacks.push({ target: a.white_werewolf.target, cause: 'white_werewolf' });

  for (const { target, cause } of attacks) {
    const p = maybeSeat(s, target);
    if (!p || !p.alive) continue;
    const isGuarded = guarded.has(target);
    const isHealed = healed === target;
    let saved = isGuarded || isHealed;
    if (isGuarded && isHealed && s.settings.guardWitchSameTarget === 'dies') saved = false;
    if (saved) {
      log(s, 'gm', `[GM] ${p.name} được ${isGuarded && isHealed ? 'Bảo Vệ và Phù Thủy' : isGuarded ? 'Bảo Vệ' : 'Phù Thủy'} cứu.`, now);
      continue;
    }
    if (cause === 'wolves' && a.cursed?.infect) {
      const father = holders(s, 'cursed_father').find((f) => !f.cursedUsed);
      if (father) {
        father.cursedUsed = true;
        p.infected = true;
        p.wolfSide = true;
        note(s, p.id, 'Bạn đã bị Sói Cha Nguyền lây nhiễm. Từ nay bạn thuộc phe Sói và thức dậy cùng bầy sói (vẫn giữ năng lực cũ).');
        log(s, 'gm', `[GM] ${p.name} bị lây nhiễm thành sói.`, now);
        continue;
      }
    }
    if (p.role === 'elder' && hasPower(s, p, 'elder') && (p.elderLives ?? 1) > 1) {
      p.elderLives = (p.elderLives ?? 2) - 1;
      log(s, 'gm', `[GM] Già Làng ${p.name} mất một mạng nhưng vẫn sống.`, now);
      continue;
    }
    const rust = p.role === 'knight' && hasPower(s, p, 'knight') && (cause === 'wolves' || cause === 'big_bad_wolf');
    kill(s, p.id, cause, now, rid);
    if (rust) {
      const victim = seatsAfter(s, p.id).find((q) => q.alive && q.wolfSide);
      if (victim) {
        s.pendingKnightRust = victim.id;
        log(s, 'gm', `[GM] Kiếm rỉ của Hiệp Sĩ: ${victim.name} sẽ chết vào sáng hôm sau.`, now);
      }
    }
  }
  if (a.witch?.poison !== null && a.witch?.poison !== undefined) kill(s, a.witch.poison, 'poison', now, rid);

  // Collect public death announcements from this dawn.
  s.dayNum = s.nightNum;
  s.phase = 'day';
  const deathsLogged = s.log.slice(startLog).filter((e) => e.vis === 'public').map((e) => e.text);
  for (const e of s.log.slice(startLog)) e.at = `D${s.dayNum}`;
  if (deathsLogged.length === 0) {
    announcements.push('Đêm qua bình yên, không ai chết.');
    log(s, 'public', 'Đêm qua bình yên, không ai chết.', now);
  } else announcements.push(...deathsLogged);

  // Bear tamer.
  for (const b of holders(s, 'bear_tamer')) {
    if (!hasPower(s, b, 'bear_tamer')) continue;
    const { left, right } = aliveNeighbours(s, b.id);
    const growl = b.wolfSide || !!left?.wolfSide || !!right?.wolfSide;
    const t = growl ? 'Con gấu gầm gừ!' : 'Con gấu im lặng.';
    announcements.push(t);
    log(s, 'public', t, now);
  }
  if (s.ravenMark !== null) {
    const p = maybeSeat(s, s.ravenMark);
    if (p?.alive) {
      const t = `Quạ đã đánh dấu ${p.name} — người này bị cộng thêm 2 phiếu hôm nay.`;
      announcements.push(t);
      log(s, 'public', t, now);
    }
  }
  if (s.peekAlert?.caughtName) log(s, 'gm', `[GM] Bầy sói phát hiện Cô Bé là ${s.peekAlert.caughtName}.`, now);

  s.day = {
    n: s.dayNum,
    stage: 'dawn',
    announcements,
    speaking: null,
    vote: null,
    lastResult: null,
    lynchCount: 0,
    judgeSecondVote: false,
    accused: null,
    votersAllowed: s.nextDayVoters ?? null,
  };
  s.nextDayVoters = null;
  if (s.settings.autoShowRecaps) s.recaps[`N${s.nightNum}`] = { tv: true, players: true };
  checkWin(s, now);
}
