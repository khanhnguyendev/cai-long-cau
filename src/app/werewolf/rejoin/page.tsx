import type { Metadata } from 'next';
import Rejoin from '@/apps/werewolf/components/home/Rejoin';

export const metadata: Metadata = { title: 'Vào lại phòng', robots: { index: false } };

export default function Page() {
  return <Rejoin />;
}
