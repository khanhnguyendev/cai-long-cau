import type { Metadata } from 'next';
import Home from '@/apps/badminton-tour/components/Home';

export const metadata: Metadata = {
  title: { absolute: 'Giải cầu lông · CLC' },
  alternates: { canonical: '/badminton-tour' },
};

export default function Page() {
  return <Home />;
}
