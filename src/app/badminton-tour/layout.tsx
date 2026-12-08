import type { Metadata, Viewport } from 'next';
import { OG_BASE } from '@/platform/meta';
import { ToastProvider } from '@/platform/ui/ui';
import { LangProvider } from '@/apps/badminton-tour/client/i18n';

const description = 'Giải cầu lông của nhóm CLC: lịch thi đấu, tính điểm trực tiếp, bảng xếp hạng và sơ đồ giải.';

export const metadata: Metadata = {
  title: { default: 'Giải cầu lông', template: '%s · Giải cầu lông · CLC' },
  description,
  appleWebApp: { title: 'Giải cầu lông' },
  openGraph: { ...OG_BASE, type: 'website', title: 'Giải cầu lông · CLC', description },
  twitter: { card: 'summary_large_image', title: 'Giải cầu lông · CLC', description },
};

export const viewport: Viewport = {
  themeColor: '#0b2a5b',
};

export default function BadmintonLayout({ children }: { children: React.ReactNode }) {
  return (
    <LangProvider>
      <ToastProvider>
        <div className="min-h-dvh">{children}</div>
      </ToastProvider>
    </LangProvider>
  );
}
