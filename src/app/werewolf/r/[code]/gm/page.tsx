import type { Metadata } from 'next';
import { Suspense } from 'react';
import GMApp from '@/apps/werewolf/components/gm/GMApp';
import { Spinner } from '@/platform/ui/ui';

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return { title: `Quản trò · phòng ${code.toUpperCase()}`, robots: { index: false } };
}

async function Inner({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <GMApp code={code.toUpperCase()} />;
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner params={params} />
    </Suspense>
  );
}
