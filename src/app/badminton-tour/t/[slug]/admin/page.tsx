import type { Metadata } from 'next';
import { Suspense } from 'react';
import Admin from '@/apps/badminton-tour/components/Admin';
import { Spinner } from '@/platform/ui/ui';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Quản trị · ${slug}`, robots: { index: false } };
}

async function Inner({ params, searchParams }: Props) {
  const { slug } = await params;
  void searchParams;
  return <Admin slug={slug} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<Spinner />}>
      <Inner {...props} />
    </Suspense>
  );
}
