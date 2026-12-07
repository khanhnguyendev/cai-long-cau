import type { Metadata, Viewport } from 'next';
import { OG_BASE } from '@/platform/meta';

const description = 'Quản trò và chơi Ma Sói cùng nhau: điện thoại riêng, quản trò và màn hình TV.';

export const metadata: Metadata = {
  title: { default: 'Ma Sói', template: '%s · Ma Sói · CLC' },
  description,
  appleWebApp: { title: 'Ma Sói' },
  openGraph: { ...OG_BASE, type: 'website', title: 'Ma Sói · CLC', description },
  twitter: { card: 'summary_large_image', title: 'Ma Sói · CLC', description },
};

export const viewport: Viewport = {
  themeColor: '#0c0a18',
};

export default function WerewolfLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-night min-h-dvh">{children}</div>;
}
