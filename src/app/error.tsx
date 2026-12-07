'use client';
import { ErrorScreen } from '@/platform/ui/ErrorScreen';

export default function HubError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} home={{ href: '/', label: 'Về trang chủ CLC' }} />;
}
