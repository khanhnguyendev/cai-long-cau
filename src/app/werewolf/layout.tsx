import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Ma Sói',
  description: 'Quản trò và chơi Ma Sói cùng nhau: điện thoại riêng, quản trò và màn hình TV.',
};

export const viewport: Viewport = {
  themeColor: '#0c0a18',
};

export default function WerewolfLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-night min-h-dvh">{children}</div>;
}
