import type { Metadata } from 'next';
import { Suspense } from 'react';
import LiveScreen from '@/apps/badminton-tour/components/LiveScreen';
import { Spinner } from '@/platform/ui/ui';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Trực tiếp · ${slug}`, robots: { index: false } };
}

async function Inner({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const r = Number(typeof sp.rotate === 'string' ? sp.rotate : '');
  const rotate = Number.isFinite(r) && r >= 5 ? Math.min(r, 600) : null;
  return <LiveScreen slug={slug} rotate={rotate} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner {...props} />
    </Suspense>
  );
}
