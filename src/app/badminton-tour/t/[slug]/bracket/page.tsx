import type { Metadata } from 'next';
import { Suspense } from 'react';
import Bracket from '@/apps/badminton-tour/components/Bracket';
import { Spinner } from '@/platform/ui/ui';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Sơ đồ giải · ${slug}`, robots: { index: false } };
}

async function Inner({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const team = typeof sp.team === 'string' ? sp.team : null;
  return <Bracket slug={slug} team={team} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner {...props} />
    </Suspense>
  );
}
