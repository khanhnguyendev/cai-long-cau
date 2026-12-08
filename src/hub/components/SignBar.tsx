import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { Logo } from '@/hub/components/Logo';
import { Court } from '@/hub/components/Court';

/** Top of an inner hub page: the way back on the left, page context on the right. */
export function SignBar({ back = { href: '/', label: 'CLC' }, children }: { back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-3 px-3 pt-2 sm:px-5">
      <Link
        href={back.href}
        className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface-2 py-1 pl-2 pr-4 text-sm font-semibold transition-colors duration-150 hover:bg-surface-3"
      >
        <ChevronLeft className="size-5" aria-hidden />
        {back.label === 'CLC' ? <Logo className="-my-0.5 h-10" /> : back.label}
      </Link>
      {children}
    </div>
  );
}

/** The floating window every hub page sits in. */
export function Window({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pb-2.5 sm:px-6 sm:pb-10" style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}>
      <Court />
      <div className="window mx-auto flex min-h-[calc(100dvh-1.25rem)] w-full max-w-3xl flex-col sm:mt-6 sm:min-h-[calc(100dvh-4rem)]">{children}</div>
    </div>
  );
}
