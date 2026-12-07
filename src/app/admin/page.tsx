import { connection } from 'next/server';
import { Suspense } from 'react';
import { adminOverview } from '@/hub/server/admin';
import { getViewer } from '@/hub/server/account';
import { hubConfigured } from '@/hub/server/data';
import { AdminFrame, LoginForm, NotConfigured } from '@/hub/admin/AdminShell';
import { AdminHome } from '@/hub/admin/AdminHome';
import { AdminSkeleton } from '@/hub/components/Skeletons';

export const metadata = { title: 'Quản trị', robots: { index: false } };

async function Gate() {
  await connection(); // env + cookie checks must run per request, never at build time
  if (!hubConfigured()) return <NotConfigured />;
  const v = await getViewer();
  if (!v?.isAdmin) return <LoginForm email={v?.email} />;
  const data = await adminOverview();
  return <AdminHome {...data} />;
}

export default function Page() {
  return (
    <AdminFrame>
      <Suspense fallback={<AdminSkeleton />}>
        <Gate />
      </Suspense>
    </AdminFrame>
  );
}
