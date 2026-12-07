import type { RoleId, Team } from './types';

export interface RoleDef {
  id: RoleId;
  name: string; // Vietnamese
  team: Team;
  wolfSide: boolean; // starts on the wolf side
  short: string; // one-line power description (Vietnamese)
  min?: number; // fixed group size (sisters 2, brothers 3)
}

export const ROLES: Record<RoleId, RoleDef> = {
  werewolf: { id: 'werewolf', name: 'Ma Sói', team: 'wolf', wolfSide: true, short: 'Mỗi đêm cùng bầy sói chọn một người để cắn.' },
  big_bad_wolf: { id: 'big_bad_wolf', name: 'Sói Hắc Ám', team: 'wolf', wolfSide: true, short: 'Cắn thêm một người mỗi đêm, chừng nào chưa có Sói / Chó Sói / Đứa Trẻ Hoang nào chết.' },
  cursed_father: { id: 'cursed_father', name: 'Sói Cha Nguyền', team: 'wolf', wolfSide: true, short: 'Một lần mỗi ván: biến nạn nhân của bầy sói thành sói thay vì giết.' },
  white_werewolf: { id: 'white_werewolf', name: 'Sói Trắng', team: 'solo', wolfSide: true, short: 'Thức cùng bầy sói; đêm chẵn được giết một con sói. Thắng khi là người duy nhất còn sống.' },
  villager: { id: 'villager', name: 'Dân Làng', team: 'village', wolfSide: false, short: 'Không có năng lực đặc biệt. Dùng lý lẽ để tìm sói.' },
  seer: { id: 'seer', name: 'Tiên Tri', team: 'village', wolfSide: false, short: 'Mỗi đêm xem vai trò của một người.' },
  witch: { id: 'witch', name: 'Phù Thủy', team: 'village', wolfSide: false, short: 'Có một bình cứu và một bình độc, mỗi bình dùng một lần.' },
  hunter: { id: 'hunter', name: 'Thợ Săn', team: 'village', wolfSide: false, short: 'Khi chết, bắn chết ngay một người khác.' },
  cupid: { id: 'cupid', name: 'Thần Tình Yêu', team: 'village', wolfSide: false, short: 'Đêm đầu ghép đôi hai người. Một người chết, người kia chết theo.' },
  little_girl: { id: 'little_girl', name: 'Cô Bé', team: 'village', wolfSide: false, short: 'Có thể hé mắt nhìn bầy sói — nhưng có thể bị phát hiện.' },
  guard: { id: 'guard', name: 'Bảo Vệ', team: 'village', wolfSide: false, short: 'Mỗi đêm bảo vệ một người khỏi sói. Không bảo vệ cùng một người hai đêm liên tiếp.' },
  elder: { id: 'elder', name: 'Già Làng', team: 'village', wolfSide: false, short: 'Chịu được một lần sói cắn. Nếu bị dân làng giết, dân mất hết năng lực.' },
  scapegoat: { id: 'scapegoat', name: 'Kẻ Thế Mạng', team: 'village', wolfSide: false, short: 'Chết thay khi phiếu treo cổ hòa; được chọn ai bỏ phiếu ngày hôm sau.' },
  idiot: { id: 'idiot', name: 'Thằng Ngốc', team: 'village', wolfSide: false, short: 'Bị treo cổ thì lật bài và sống sót, nhưng mất quyền bỏ phiếu.' },
  sisters: { id: 'sisters', name: 'Hai Chị Em', team: 'village', wolfSide: false, short: 'Hai người biết mặt nhau.', min: 2 },
  brothers: { id: 'brothers', name: 'Ba Anh Em', team: 'village', wolfSide: false, short: 'Ba người biết mặt nhau.', min: 3 },
  fox: { id: 'fox', name: 'Cáo', team: 'village', wolfSide: false, short: 'Đánh hơi một nhóm 3 người; nếu không có sói thì mất năng lực.' },
  bear_tamer: { id: 'bear_tamer', name: 'Người Dắt Gấu', team: 'village', wolfSide: false, short: 'Mỗi sáng con gấu gầm gừ nếu người ngồi cạnh bạn là sói.' },
  knight: { id: 'knight', name: 'Hiệp Sĩ Kiếm Rỉ', team: 'village', wolfSide: false, short: 'Nếu bị sói cắn, con sói đầu tiên bên trái bạn chết vào đêm sau.' },
  judge: { id: 'judge', name: 'Thẩm Phán Nói Lắp', team: 'village', wolfSide: false, short: 'Một lần mỗi ván: yêu cầu thêm một lượt bỏ phiếu ngay trong ngày.' },
  servant: { id: 'servant', name: 'Người Hầu Tận Tụy', team: 'village', wolfSide: false, short: 'Có thể nhận lấy vai trò của người vừa bị treo cổ.' },
  actor: { id: 'actor', name: 'Diễn Viên', team: 'village', wolfSide: false, short: 'Mỗi đêm mượn năng lực của một trong 3 lá bài để dùng.' },
  raven: { id: 'raven', name: 'Quạ', team: 'village', wolfSide: false, short: 'Mỗi đêm đánh dấu một người: người đó bị +2 phiếu ngày hôm sau.' },
  wolf_hound: { id: 'wolf_hound', name: 'Chó Sói', team: 'village', wolfSide: false, short: 'Đêm đầu chọn theo phe Dân hay phe Sói.' },
  wild_child: { id: 'wild_child', name: 'Đứa Trẻ Hoang', team: 'village', wolfSide: false, short: 'Chọn một hình mẫu. Nếu hình mẫu chết, bạn hóa sói.' },
  thief: { id: 'thief', name: 'Kẻ Trộm', team: 'village', wolfSide: false, short: 'Đêm đầu được đổi lấy một trong 2 lá bài thừa.' },
  piper: { id: 'piper', name: 'Người Thổi Sáo', team: 'solo', wolfSide: false, short: 'Mỗi đêm mê hoặc 2 người. Thắng khi mọi người còn sống đều bị mê hoặc.' },
  angel: { id: 'angel', name: 'Thiên Thần', team: 'solo', wolfSide: false, short: 'Thắng ngay nếu bị loại ở ngày/đêm đầu tiên; nếu không thành Dân Làng.' },
};

export const ROLE_ORDER: RoleId[] = [
  'werewolf', 'big_bad_wolf', 'cursed_father', 'white_werewolf',
  'villager', 'seer', 'witch', 'hunter', 'cupid', 'little_girl', 'guard', 'elder', 'scapegoat', 'idiot',
  'sisters', 'brothers', 'fox', 'bear_tamer', 'knight', 'judge', 'servant', 'actor', 'raven',
  'wolf_hound', 'wild_child', 'thief', 'piper', 'angel',
];

export const TEAM_LABEL: Record<Team, string> = {
  wolf: 'Phe Sói',
  village: 'Phe Dân',
  solo: 'Đơn độc',
};

/** Roles whose power belongs to the village and is lost if the Elder is killed by the village. */
export const VILLAGE_POWER_ROLES: RoleId[] = [
  'seer', 'witch', 'hunter', 'little_girl', 'guard', 'scapegoat', 'idiot', 'fox', 'bear_tamer', 'knight', 'judge', 'servant', 'actor', 'raven',
];

/** Cards the Actor may borrow (night powers handled by the engine). */
export const ACTOR_CARD_OPTIONS: RoleId[] = ['seer', 'guard', 'fox', 'raven'];

export type DeckPreset = 'basic' | 'advanced' | 'full';

export const PRESET_ROLES: Record<DeckPreset, RoleId[]> = {
  basic: ['werewolf', 'villager', 'seer', 'witch', 'hunter', 'cupid', 'little_girl', 'thief'],
  advanced: [
    'werewolf', 'big_bad_wolf', 'villager', 'seer', 'witch', 'hunter', 'cupid', 'little_girl', 'thief',
    'guard', 'elder', 'scapegoat', 'idiot', 'fox', 'bear_tamer', 'knight', 'sisters', 'brothers', 'raven',
  ],
  full: ROLE_ORDER,
};

export function roleName(r: RoleId | null | undefined): string {
  return r ? ROLES[r].name : 'Chưa rõ';
}
