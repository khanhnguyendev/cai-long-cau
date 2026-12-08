/**
 * Every CLC app. The hub page (/) lists these; add an entry when a new app starts.
 * id = folder name under src/apps and src/app, URL prefix, Realtime topic prefix.
 * DB prefix = id with '-' → '_' (badminton-tour → badminton_tour_*).
 */
export type AppStatus = 'live' | 'soon';

export interface ClcApp {
  id: string;
  name: string;
  tagline: string;
  href: string;
  status: AppStatus;
  /** Label of the open button on the hub space. */
  cta: string;
  icon: 'moon' | 'trophy';
}

export const APPS: ClcApp[] = [
  {
    id: 'werewolf',
    name: 'Ma Sói',
    tagline: 'Quản trò Ma Sói cho cả nhóm: điện thoại riêng, quản trò và màn hình TV.',
    href: '/werewolf',
    status: 'live',
    cta: 'Mở phòng',
    icon: 'moon',
  },
  {
    id: 'badminton-tour',
    name: 'Giải cầu lông',
    tagline: 'Lịch thi đấu, tính điểm trực tiếp, bảng xếp hạng và sơ đồ giải cầu lông của nhóm.',
    href: '/badminton-tour',
    status: 'live',
    cta: 'Xem giải',
    icon: 'trophy',
  },
];
