import { Suspense } from 'react';
import ScreenApp from '@/apps/werewolf/components/screen/ScreenApp';
import { Spinner } from '@/platform/ui/ui';

async function Inner({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ScreenApp code={code.toUpperCase()} />;
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner params={params} />
    </Suspense>
  );
}
