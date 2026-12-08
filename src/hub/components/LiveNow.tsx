import Link from 'next/link';
import { ArrowRight, CalendarDays, Moon, Trophy } from 'lucide-react';
import type { LiveItem } from '@/platform/live';
import { cx } from '@/platform/ui/cx';

const ICON: Record<LiveItem['kind'], typeof Moon> = { event: CalendarDays, werewolf: Moon, 'badminton-tour': Trophy };
const TILE: Record<LiveItem['kind'], string> = {
  event: 'bg-primary/12 text-primary',
  // the app's own colours (as on its hub space), without the space's decorative glow
  werewolf: 'bg-linear-140 from-ww-1 to-ww-2 text-white',
  'badminton-tour': 'bg-linear-140 from-bt-1 to-bt-2 text-bt-ink',
};

/** "Đang diễn ra": events in progress, tournaments being played and open Ma Sói rooms. */
export function LiveNow({ items }: { items: LiveItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="live-now" className="flex flex-col gap-3 px-1">
      <h2 id="live-now" className="flex items-center gap-2.5 font-title text-lg">
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inset-0 animate-ping rounded-full bg-danger opacity-60 motion-reduce:hidden" />
          <span className="relative size-2.5 rounded-full bg-danger" />
        </span>
        Đang diễn ra
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((it) => {
          const Icon = ICON[it.kind];
          return (
            <li key={it.key} className="reveal">
              <Link
                href={it.href}
                className="lift group flex items-center gap-3.5 rounded-[20px] border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-[0_10px_30px_-18px_rgb(15_17_21/0.35)] sm:gap-4 sm:p-4"
              >
                <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', TILE[it.kind])} aria-hidden>
                  <Icon className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-title text-[1.0625rem] leading-snug">{it.title}</span>
                  <span className="truncate text-[13px] text-muted">{it.detail}</span>
                </span>
                <span className="inline-flex size-11 shrink-0 items-center justify-center gap-1 rounded-full bg-surface-2 text-sm font-semibold transition-colors duration-150 group-hover:bg-surface-3 sm:size-auto sm:min-h-11 sm:px-3.5">
                  <span className="max-sm:sr-only">{it.cta}</span>
                  <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
