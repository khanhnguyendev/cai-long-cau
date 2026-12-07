/** Turns plain public-log lines into tones and highlightable parts for display. Pure: no React. */
import { ROLES } from '@/apps/werewolf/engine/roles';
import type { RoleId } from '@/apps/werewolf/engine/types';

export type LogTone = 'death' | 'win' | 'captain' | 'vote' | 'night' | 'calm' | 'reveal' | 'info';

export type LogPart =
  | { kind: 'text'; text: string }
  | { kind: 'name'; text: string }
  | { kind: 'role'; text: string; role: RoleId };

export interface Ballot {
  from: string;
  to: string;
}

const DEATH = /chết trong đêm|chết vì đau buồn|bị Thợ Săn bắn|bị treo cổ|bị hy sinh|bị quản trò loại|phải chết thay|^Thợ Săn .+ bắn /;

export function toneOf(text: string): LogTone {
  if (/chiến thắng!|— hòa!$|Thiên Thần thắng!/.test(text)) return 'win';
  if (/^Đêm \d+ buông xuống/.test(text)) return 'night';
  if (/bình yên/.test(text)) return 'calm';
  if (DEATH.test(text)) return 'death';
  if (/Đội Trưởng/.test(text)) return 'captain';
  if (/phiếu|Kết quả xác nhận|^Bắt đầu bầu/.test(text)) return 'vote';
  if (/lật bài|lộ diện|Con gấu|Quạ đã|Già Làng|Thẩm Phán|Kẻ Thế Mạng chọn/.test(text)) return 'reveal';
  return 'info';
}

/** "Chi tiết phiếu: A → B; C → phiếu trắng." → ballots, or null for any other line. */
export function ballotsOf(text: string): Ballot[] | null {
  const m = /^Chi tiết phiếu: (.*?)\.?$/.exec(text);
  if (!m) return null;
  return m[1]
    .split('; ')
    .map((pair) => pair.split(' → '))
    .filter((x) => x.length === 2)
    .map(([from, to]) => ({ from, to }));
}

const ROLE_BY_NAME = new Map<string, RoleId>(Object.values(ROLES).map((r) => [r.name, r.id]));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Split a line into plain text, player names and role names (longest match first, whole words only). */
export function tokenize(text: string, names: string[]): LogPart[] {
  const seat = new Set(names.filter(Boolean));
  const terms = [...new Set([...seat, ...ROLE_BY_NAME.keys()])].sort((a, b) => b.length - a.length);
  if (!terms.length) return [{ kind: 'text', text }];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const parts: LogPart[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) parts.push({ kind: 'text', text: text.slice(last, i) });
    const t = m[1];
    const role = ROLE_BY_NAME.get(t);
    parts.push(seat.has(t) || !role ? { kind: 'name', text: t } : { kind: 'role', text: t, role });
    last = i + t.length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

/** 'N1' → 'Đêm 1', 'D2' → 'Ngày 2', 'L' → 'Bắt đầu', 'E' → 'Kết thúc'. */
export function phaseName(at: string): string {
  if (at.startsWith('N')) return `Đêm ${at.slice(1)}`;
  if (at.startsWith('D')) return `Ngày ${at.slice(1)}`;
  if (at === 'E') return 'Kết thúc';
  return 'Bắt đầu';
}
