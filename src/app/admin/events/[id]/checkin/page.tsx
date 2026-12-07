import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getViewer } from '@/hub/server/account';
import { hubConfigured } from '@/hub/server/data';
import { AdminFrame, LoginForm, NotConfigured } from '@/hub/admin/AdminShell';
import { CheckinBoard } from '@/hub/admin/CheckinBoard';
import { Spinner } from '@/platform/ui/ui';

export const metadata = { title: 'Check-in', robots: { index: false } };

async function Gate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!hubConfigured()) return <AdminFrame><NotConfigured /></AdminFrame>;
  const v = await getViewer();
  if (!v?.isAdmin) return <AdminFrame><LoginForm email={v?.email} /></AdminFrame>;
  return <CheckinBoard eventId={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="theme-night bg-[#0c0a18] text-fg"><Spinner label="Đang mở màn hình check-in" /></div>}>
      <Gate params={params} />
    </Suspense>
  );
}
