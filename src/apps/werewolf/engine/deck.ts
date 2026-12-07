import { PRESET_ROLES, ROLES, ROLE_ORDER, roleName, type DeckPreset } from './roles';
import type { RoleId, Settings } from './types';

export type Deck = Partial<Record<RoleId, number>>;

const SPECIAL_PRIORITY: RoleId[] = [
  'seer', 'witch', 'hunter', 'cupid', 'guard', 'little_girl', 'thief', 'elder', 'idiot', 'fox', 'knight',
  'bear_tamer', 'scapegoat', 'raven', 'wild_child', 'piper', 'wolf_hound', 'judge', 'servant', 'angel',
  'actor', 'sisters', 'brothers',
];
const WOLF_PRIORITY: RoleId[] = ['werewolf', 'big_bad_wolf', 'cursed_father', 'white_werewolf'];

export function deckSize(deck: Deck): number {
  return Object.values(deck).reduce((s, n) => s + (n ?? 0), 0);
}

export function wolfCount(deck: Deck): number {
  return WOLF_PRIORITY.reduce((s, r) => s + (deck[r] ?? 0), 0);
}

/** Build a suggested deck for the preset and player count. */
export function suggestDeck(preset: DeckPreset, players: number): Deck {
  const allowed = new Set(PRESET_ROLES[preset]);
  const deck: Deck = {};
  const wolves = Math.max(1, Math.round(players / 4));
  const specialWolves = WOLF_PRIORITY.filter((r) => r !== 'werewolf' && allowed.has(r));
  // at most one special wolf per 2 wolves
  let w = 0;
  for (const r of specialWolves) {
    if (w >= Math.floor(wolves / 2)) break;
    deck[r] = 1;
    w++;
  }
  deck.werewolf = wolves - w;
  const total = players + (allowed.has('thief') && players >= 7 ? 2 : 0);
  if (total !== players) deck.thief = 1;
  let remaining = total - wolves - (deck.thief ?? 0);
  const budget = Math.max(0, remaining - Math.ceil(players / 4)); // keep a few villagers
  let used = 0;
  for (const r of SPECIAL_PRIORITY) {
    if (r === 'thief' || !allowed.has(r)) continue;
    const size = ROLES[r].min ?? 1;
    if (used + size > budget) continue;
    deck[r] = size;
    used += size;
  }
  remaining -= used;
  deck.villager = (deck.villager ?? 0) + remaining;
  if (!deck.villager) delete deck.villager;
  return deck;
}

export interface DeckCheck {
  errors: string[];
  warnings: string[];
}

export function validateDeck(deck: Deck, players: number, settings: Settings): DeckCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const size = deckSize(deck);
  const needed = players + (deck.thief ? 2 : 0);
  if (players < 6) errors.push(`Cần ít nhất 6 người chơi (hiện có ${players}).`);
  if (players > 20) errors.push('Tối đa 20 người chơi.');
  if (size !== needed)
    errors.push(
      deck.thief
        ? `Có Kẻ Trộm nên bộ bài cần ${needed} lá (số người + 2), hiện có ${size}.`
        : `Bộ bài cần ${needed} lá, hiện có ${size}.`,
    );
  if (wolfCount(deck) < 1) errors.push('Cần ít nhất 1 con sói.');
  for (const r of ROLE_ORDER) {
    const n = deck[r] ?? 0;
    const min = ROLES[r].min;
    if (min && n !== 0 && n !== min) errors.push(`${roleName(r)} phải có đúng ${min} lá.`);
    if (!min && r !== 'werewolf' && r !== 'villager' && n > 1) errors.push(`${roleName(r)} chỉ được 1 lá.`);
  }
  if ((deck.thief ?? 0) > 0 && settings.dealMode === 'physical')
    warnings.push('Kẻ Trộm với bài vật lý: quản trò tự xử lý 2 lá thừa.');
  if (deck.actor && settings.actorCards.length !== 3) errors.push('Diễn Viên cần đúng 3 lá bài để mượn.');
  const ratio = wolfCount(deck) / Math.max(1, players);
  if (ratio > 0.34) warnings.push('Số sói khá nhiều so với số người — phe Sói có lợi thế.');
  if (ratio < 0.15 && players >= 8) warnings.push('Số sói khá ít — phe Dân có lợi thế.');
  if (!deck.seer && !deck.fox) warnings.push('Không có Tiên Tri hay Cáo — dân làng thiếu thông tin.');
  return { errors, warnings };
}

export function deckToList(deck: Deck): RoleId[] {
  const list: RoleId[] = [];
  for (const r of ROLE_ORDER) for (let i = 0; i < (deck[r] ?? 0); i++) list.push(r);
  return list;
}
