import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Ma Sói',
  description: 'Quản trò và chơi Ma Sói cùng nhau: điện thoại riêng, quản trò và màn hình TV.',
};

export default function WerewolfLayout({ children }: { children: React.ReactNode }) {
  return children;
}
