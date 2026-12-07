import type { Metadata } from 'next';
import Home from '@/apps/werewolf/components/home/Home';

export const metadata: Metadata = {
  title: { absolute: 'Ma Sói · CLC' },
  alternates: { canonical: '/werewolf' },
};

export default function Page() {
  return <Home />;
}
