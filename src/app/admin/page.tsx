import { connection } from 'next/server';
import { Suspense } from 'react';
import { adminConfigured, adminOverview, isAdmin } from '@/hub/server/admin';
import { hubConfigured } from '@/hub/server/data';
import { AdminFrame, LoginForm, NotConfigured } from '@/hub/admin/AdminShell';
import { AdminHome } from '@/hub/admin/AdminHome';
import { Spinner } from '@/platform/ui/ui';

export const metadata = { title: 'Quản trị' };

async function Gate() {
  await connection(); // env + cookie checks must run per request, never at build time
  if (!adminConfigured() || !hubConfigured()) return <NotConfigured />;
  if (!(await isAdmin())) return <LoginForm />;
  const data = await adminOverview();
  return <AdminHome {...data} />;
}

export default function Page() {
  return (
    <AdminFrame>
      <Suspense fallback={<Spinner />}>
        <Gate />
      </Suspense>
    </AdminFrame>
  );
}
