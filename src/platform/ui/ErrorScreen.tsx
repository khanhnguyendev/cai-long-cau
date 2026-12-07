'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from './ui';

/**
 * Fallback for a route's error.tsx: says what happened in plain words and offers a retry
 * (re-fetches and re-renders the segment) plus a way out. The server's digest is shown small
 * so a screenshot is enough to find the log line.
 */
export function ErrorScreen({ error, retry, home }: { error: unknown; retry: () => void; home: { href: string; label: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : '';
  return (
    <main className="safe-pad mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-6 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-danger/10 text-danger-fg">
        <TriangleAlert className="size-8" aria-hidden />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-4xl leading-none">Có trục trặc rồi</h1>
        <p className="text-pretty text-muted">Trang này chưa tải được. Thường chỉ là mạng chập chờn, bạn thử lại nhé.</p>
      </div>
      <div className="flex w-full flex-col gap-2">
        <Button size="lg" className="w-full" icon={<RotateCw className="size-5" aria-hidden />} onClick={() => retry()}>
          Thử lại
        </Button>
        <Link href={home.href} className="inline-flex min-h-12 items-center justify-center rounded-xl font-semibold text-muted transition-colors duration-150 hover:text-fg">
          {home.label}
        </Link>
      </div>
      {digest && <p className="text-xs text-muted tabular">Mã lỗi: {digest}</p>}
    </main>
  );
}
