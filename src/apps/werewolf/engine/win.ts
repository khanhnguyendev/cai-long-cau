import type { GameState, Winner } from './types';
import { alive, log } from './util';

export const WINNER_LABEL: Record<Winner, string> = {
  village: 'Phe Dân Làng chiến thắng!',
  wolves: 'Phe Ma Sói chiến thắng!',
  lovers: 'Cặp đôi chiến thắng!',
  white_werewolf: 'Sói Trắng chiến thắng!',
  piper: 'Người Thổi Sáo chiến thắng!',
  angel: 'Thiên Thần chiến thắng!',
  none: 'Không ai sống sót — hòa!',
};

function finish(s: GameState, w: Winner, winners: number[], now: number) {
  s.winner = w;
  s.winners = winners;
  s.phase = 'end';
  s.pending = [];
  if (s.day) {
    s.day.vote = null;
    s.day.speaking = null;
  }
  log(s, 'public', WINNER_LABEL[w], now);
  if (s.settings.autoShowRecaps) s.recaps.game = { tv: true, players: true };
}

/** Returns true if the game ended. */
export function checkWin(s: GameState, now: number): boolean {
  if (s.phase === 'lobby' || s.phase === 'end') return s.phase === 'end';
  if (s.winner === 'angel') {
    finish(s, 'angel', s.winners, now);
    return true;
  }
  const live = alive(s);
  if (live.length === 0) {
    finish(s, 'none', [], now);
    return true;
  }
  const lovers = live.filter((p) => p.lover);
  if (lovers.length === 2 && lovers[0].wolfSide !== lovers[1].wolfSide) {
    const others = live.filter((p) => !p.lover && p.role !== 'cupid');
    if (others.length === 0) {
      const cupid = s.seats.filter((p) => p.role === 'cupid').map((p) => p.id);
      finish(s, 'lovers', [...lovers.map((p) => p.id), ...cupid], now);
      return true;
    }
  }
  if (live.length === 1 && live[0].role === 'white_werewolf') {
    finish(s, 'white_werewolf', [live[0].id], now);
    return true;
  }
  const piper = live.find((p) => p.role === 'piper');
  if (piper && live.every((p) => p.id === piper.id || p.charmed)) {
    finish(s, 'piper', [piper.id], now);
    return true;
  }
  const wolves = live.filter((p) => p.wolfSide);
  const others = live.filter((p) => !p.wolfSide);
  if (wolves.length === 0) {
    finish(
      s,
      'village',
      s.seats.filter((p) => !p.wolfSide && p.role !== 'piper').map((p) => p.id),
      now,
    );
    return true;
  }
  if (others.length === 0 || (s.settings.wolvesWinOnParity && wolves.length >= others.length)) {
    finish(
      s,
      'wolves',
      s.seats.filter((p) => p.wolfSide && p.role !== 'white_werewolf').map((p) => p.id),
      now,
    );
    return true;
  }
  return false;
}
