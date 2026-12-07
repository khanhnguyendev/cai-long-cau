import { roleName } from './roles';
import type { DeathCause, GameState } from './types';
import { name } from './util';
import { WINNER_LABEL } from './win';

export interface RecapSection {
  title: string;
  lines: string[];
}
export interface Recap {
  key: string;
  title: string;
  sections: RecapSection[];
}

const CAUSE_FULL: Record<DeathCause, string> = {
  wolves: 'bị sói cắn',
  big_bad_wolf: 'bị Sói Hắc Ám cắn',
  white_werewolf: 'bị Sói Trắng giết',
  poison: 'bị Phù Thủy đầu độc',
  lover: 'chết theo người yêu',
  hunter: 'bị Thợ Săn bắn',
  lynch: 'bị treo cổ',
  scapegoat: 'chết thay (Kẻ Thế Mạng)',
  knight_rust: 'chết vì kiếm rỉ của Hiệp Sĩ',
  gm: 'bị quản trò loại',
};

function phaseTitle(at: string): string {
  if (at.startsWith('N')) return `Đêm ${at.slice(1)}`;
  if (at.startsWith('D')) return `Ngày ${at.slice(1)}`;
  if (at === 'L') return 'Chuẩn bị';
  return 'Kết thúc';
}

export function recapKeys(s: GameState): string[] {
  const keys: string[] = [];
  for (let n = 1; n <= s.nightNum; n++) {
    // a night recap is available once its dawn has happened
    if (n < s.nightNum || s.phase !== 'night') keys.push(`N${n}`);
  }
  if (s.phase === 'end') keys.push('game');
  return keys;
}

/** Public per-night recap: who died that night (at dawn D{n}), who remains. No hidden info. */
export function nightRecap(s: GameState, n: number, gm: boolean): Recap {
  const sections: RecapSection[] = [];
  const dawnDeaths = s.seats.filter((p) => p.death && p.death.at === `N${n}` && isNightCause(p.death.cause));
  const reveal = s.settings.revealRolesOnDeath || s.phase === 'end' || gm;
  sections.push({
    title: 'Người chết trong đêm',
    lines: dawnDeaths.length
      ? dawnDeaths.map((p) => `${p.name}${reveal ? ` (${roleName(p.role)})` : ''}${gm ? ` — ${CAUSE_FULL[p.death!.cause]}` : ''}`)
      : ['Không ai chết.'],
  });
  const remaining = s.seats.filter((p) => p.alive || (p.death && laterThan(p.death.at, n)));
  sections.push({ title: `Còn sống sau đêm ${n} (${remaining.length})`, lines: [remaining.map((p) => p.name).join(', ')] });
  if (gm) {
    sections.push({
      title: 'Diễn biến (chỉ quản trò)',
      lines: s.log.filter((e) => e.vis === 'gm' && (e.at === `N${n}`)).map((e) => e.text.replace('[GM] ', '')),
    });
  }
  return { key: `N${n}`, title: `Tóm tắt đêm ${n}`, sections };
}

function isNightCause(c: DeathCause) {
  return c !== 'lynch' && c !== 'scapegoat' && c !== 'hunter' && c !== 'gm';
}
function laterThan(at: string, n: number): boolean {
  const k = Number(at.slice(1));
  if (at.startsWith('N')) return k > n;
  if (at.startsWith('D')) return k >= n;
  return false;
}

/** Whole-game recap. Public version is meant for the end of the game (roles are revealed). */
export function gameRecap(s: GameState, gm: boolean): Recap {
  const sections: RecapSection[] = [];
  sections.push({ title: 'Kết quả', lines: [s.winner ? WINNER_LABEL[s.winner] : 'Ván chưa kết thúc.', s.winners.length ? `Người thắng: ${s.winners.map((id) => name(s, id)).join(', ')}` : ''].filter(Boolean) });
  sections.push({
    title: 'Vai trò',
    lines: s.seats.map((p) => {
      const changed = p.originalRole && p.originalRole !== p.role ? ` (ban đầu: ${roleName(p.originalRole)})` : '';
      const extra = [p.infected ? 'bị lây nhiễm' : '', p.lover ? 'người yêu' : '', p.charmed ? 'bị mê hoặc' : ''].filter(Boolean).join(', ');
      return `${p.name}: ${roleName(p.role)}${changed}${extra ? ` — ${extra}` : ''} — ${p.alive ? 'còn sống' : `chết (${phaseTitle(p.death!.at)}, ${CAUSE_FULL[p.death!.cause]})`}`;
    }),
  });
  // timeline grouped by phase
  const groups = new Map<string, string[]>();
  for (const e of s.log) {
    if (e.vis === 'gm' && !gm) continue;
    const k = e.at;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e.text.replace('[GM] ', gm && e.vis === 'gm' ? '[bí mật] ' : ''));
  }
  for (const [k, lines] of groups) sections.push({ title: phaseTitle(k), lines });
  // votes per day
  const voteLines = s.votes.map((v) => {
    const kind = v.kind === 'captain' ? 'Bầu Đội Trưởng' : v.kind === 'confirm' ? 'Xác nhận' : v.round > 1 ? 'Bỏ phiếu lại' : 'Treo cổ';
    const tally = Object.entries(v.tally)
      .map(([k, n]) => `${k === 'blank' ? 'Trắng' : k === 'live' ? 'Sống' : k === 'die' ? 'Chết' : name(s, Number(k))}: ${n}`)
      .join(', ');
    return `${phaseTitle(v.at)} — ${kind}: ${tally || 'không có phiếu'} → ${v.note}`;
  });
  if (voteLines.length) sections.push({ title: 'Các lượt bỏ phiếu', lines: voteLines });
  const hist: string[] = [];
  for (const l of s.loversHistory) hist.push(`${phaseTitle(l.at)}: ${name(s, l.seats[0])} ♥ ${name(s, l.seats[1])}`);
  for (const c of s.captainHistory) hist.push(`${phaseTitle(c.at)}: Đội Trưởng ${name(s, c.seat)} (${c.how})`);
  if (hist.length) sections.push({ title: 'Cặp đôi & Đội Trưởng', lines: hist });
  return { key: 'game', title: 'Tóm tắt cả ván', sections };
}

/** Public mid-game recap of the whole game so far (no hidden info). */
export function recapFor(s: GameState, key: string, gm: boolean): Recap | null {
  if (key === 'game') {
    if (s.phase !== 'end' && !gm) return null;
    return gameRecap(s, gm);
  }
  const m = /^N(\d+)$/.exec(key);
  if (m) return nightRecap(s, Number(m[1]), gm);
  return null;
}

export function recapToText(r: Recap): string {
  return [`== ${r.title} ==`, ...r.sections.flatMap((sec) => ['', `# ${sec.title}`, ...sec.lines.map((l) => `- ${l}`)])].join('\n');
}
