import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { adminEvent, adminOverview } from '@/hub/server/admin';
import { getViewer } from '@/hub/server/account';
import { hubConfigured } from '@/hub/server/data';
import { AdminFrame, LoginForm, NotConfigured } from '@/hub/admin/AdminShell';
import { EventEditor } from '@/hub/admin/EventEditor';
import { AdminSkeleton } from '@/hub/components/Skeletons';

export const metadata = { title: 'Sửa sự kiện', robots: { index: false } };

async function Gate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hubConfigured()) return <NotConfigured />;
  const v = await getViewer();
  if (!v?.isAdmin) return <LoginForm email={v?.email} />;
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [event, { people }] = await Promise.all([isNew ? null : adminEvent(id), adminOverview()]);
  if (!isNew && !event) notFound();
  return <EventEditor event={event} people={people} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <AdminFrame back={{ href: '/admin', label: 'Quản trị' }}>
      <Suspense fallback={<AdminSkeleton />}>
        <Gate params={params} />
      </Suspense>
    </AdminFrame>
  );
}
