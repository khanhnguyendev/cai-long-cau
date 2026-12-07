'use client';
import { ErrorScreen } from '@/platform/ui/ErrorScreen';

export default function WerewolfError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} home={{ href: '/werewolf', label: 'Về sảnh Ma Sói' }} />;
}
