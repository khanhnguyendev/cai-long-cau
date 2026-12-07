import { roleName } from './roles';
import type { DeathCause, GameState } from './types';
import { hasPower, log, maybeSeat, note, phaseLabel } from './util';

const PUBLIC_CAUSE: Record<DeathCause, string> = {
  wolves: 'chết trong đêm',
  big_bad_wolf: 'chết trong đêm',
  white_werewolf: 'chết trong đêm',
  poison: 'chết trong đêm',
  knight_rust: 'chết trong đêm',
  lover: 'chết vì đau buồn',
  hunter: 'bị Thợ Săn bắn',
  lynch: 'bị treo cổ',
  scapegoat: 'bị hy sinh (Kẻ Thế Mạng)',
  gm: 'bị quản trò loại',
};

export function publicCause(c: DeathCause, atNight: boolean): string {
  if (atNight && c === 'lover') return 'chết trong đêm';
  return PUBLIC_CAUSE[c];
}

/**
 * Kill a seat and run all chained effects (lovers, hunter, captain, elder, wild child).
 * Returns the ids that died (including chained lover deaths).
 */
export function kill(s: GameState, id: number, cause: DeathCause, now: number, rngId: () => string): number[] {
  const p = maybeSeat(s, id);
  if (!p || !p.alive) return [];
  p.alive = false;
  p.death = { cause, at: phaseLabel(s) };
  const died = [id];
  const atNight = s.phase === 'night';
  const reveal = s.settings.revealRolesOnDeath;
  log(
    s,
    'public',
    `${p.name} ${publicCause(cause, atNight)}${reveal ? ` — vai trò: ${roleName(p.role)}` : ''}.`,
    now,
  );
  log(s, 'gm', `[GM] ${p.name} (${roleName(p.role)}) chết — nguyên nhân: ${cause}.`, now);

  // Big Bad Wolf loses his extra kill once a wolf, Wolf-Hound or Wild Child has died.
  if (p.wolfSide || p.role === 'wolf_hound' || p.role === 'wild_child') s.firstKillDone = true;

  // Angel: wins if eliminated in the first round (night 1 or day 1).
  if (p.role === 'angel' && !s.winner && (s.phase === 'night' ? s.nightNum === 1 : s.dayNum === 1) && (cause === 'lynch' || cause === 'wolves' || cause === 'big_bad_wolf' || cause === 'poison')) {
    s.winner = 'angel';
    s.winners = [p.id];
    log(s, 'public', `${p.name} là Thiên Thần và đã được lên thiên đường — Thiên Thần thắng!`, now);
  }

  // Elder killed by the village (lynch, hunter, witch) → village loses powers.
  if (p.role === 'elder' && (cause === 'lynch' || cause === 'hunter' || cause === 'poison') && !s.villagePowersLost) {
    s.villagePowersLost = true;
    log(s, 'public', 'Già Làng bị chính dân làng giết — dân làng mất hết năng lực đặc biệt!', now);
  }

  // Wild child: model died → turns wolf.
  for (const w of s.seats) {
    if (w.alive && w.role === 'wild_child' && w.wildModel === id && !w.wildTurned) {
      w.wildTurned = true;
      w.wolfSide = true;
      note(s, w.id, `Hình mẫu của bạn (${p.name}) đã chết. Bạn đã hóa sói và sẽ thức dậy cùng bầy sói.`);
      log(s, 'gm', `[GM] ${w.name} (Đứa Trẻ Hoang) hóa sói.`, now);
    }
  }

  // Hunter shoots (unless powers lost).
  if (hasPower(s, p, 'hunter')) {
    s.pending.push({ id: rngId(), kind: 'hunter', seat: p.id, deadline: null });
  }
  // Captain names a successor.
  if (s.captain === id) {
    s.pending.push({ id: rngId(), kind: 'captain_successor', seat: p.id, deadline: null });
  }
  // Lovers.
  if (p.lover) {
    const other = s.seats.find((q) => q.lover && q.id !== id && q.alive);
    if (other) died.push(...kill(s, other.id, 'lover', now, rngId));
  }
  return died;
}
