import { cx } from '@/platform/ui/cx';
import { leafOf } from '../format';

/** An event's date as a small tile: day numeral over the month. */
export function DateLeaf({ iso, size = 'md', className }: { iso: string; size?: 'md' | 'lg'; className?: string }) {
  const l = leafOf(iso);
  const lg = size === 'lg';
  return (
    <span aria-hidden className={cx('flex shrink-0 flex-col items-center justify-center rounded-xl bg-surface-2 text-center', lg ? 'size-[4.5rem] rounded-2xl' : 'h-[3.25rem] w-12', className)}>
      <span className={cx('font-display tabular leading-none', lg ? 'text-3xl' : 'text-xl')}>{l.day}</span>
      <span className={cx('mt-1 font-semibold uppercase tracking-wide text-muted', lg ? 'text-xs' : 'text-[10px]')}>
        {l.weekday} · Th {l.month}
      </span>
    </span>
  );
}
