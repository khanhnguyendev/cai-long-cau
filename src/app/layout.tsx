import type { Metadata, Viewport } from 'next';
import { Mona_Sans } from 'next/font/google';
import { Suspense } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Analytics } from '@vercel/analytics/next';
import { OG_BASE } from '@/platform/meta';
import { Vitals } from '@/platform/client/Vitals';
import './globals.css';

const font = Mona_Sans({
  variable: '--font-mona',
  subsets: ['vietnamese', 'latin'],
  axes: ['wdth'],
  display: 'swap',
});

/** Production domain on Vercel; localhost in dev. Needed for absolute og:image / canonical URLs. */
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : `http://localhost:${process.env.PORT ?? 3000}`;

const description = 'Các app chơi cùng nhau của nhóm CLC (Cái Lồng Câu): Ma Sói, giải cầu lông, sự kiện và album ảnh của nhóm.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'CLC · Cái Lồng Câu', template: '%s · CLC' },
  description,
  applicationName: 'CLC · Cái Lồng Câu',
  keywords: ['Cái Lồng Câu', 'CLC', 'cầu lông', 'Tây Ninh', 'Ma Sói', 'giải cầu lông'],
  appleWebApp: { title: 'CLC', capable: true, statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  openGraph: {
    ...OG_BASE,
    type: 'website',
    title: 'CLC · Cái Lồng Câu',
    description,
  },
  twitter: { card: 'summary_large_image', title: 'CLC · Cái Lồng Câu', description },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#eceef3',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" data-scroll-behavior="smooth" className={`${font.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <Suspense fallback={null}>
          <Vitals />
        </Suspense>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
