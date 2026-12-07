import { Suspense } from 'react';
import PlayerApp from '@/apps/werewolf/components/player/PlayerApp';
import { Spinner } from '@/platform/ui/ui';

async function Inner({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PlayerApp code={code.toUpperCase()} />;
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner params={params} />
    </Suspense>
  );
}
