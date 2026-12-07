import type { Metadata, Viewport } from 'next';
import { Mona_Sans } from 'next/font/google';
import './globals.css';

const font = Mona_Sans({
  variable: '--font-mona',
  subsets: ['vietnamese', 'latin'],
  axes: ['wdth'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'CLC · Cái Lồng Câu', template: '%s · CLC' },
  description: 'Các app chơi cùng nhau của nhóm CLC (Cái Lồng Câu).',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#eceef3',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${font.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
