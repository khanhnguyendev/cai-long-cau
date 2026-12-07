import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { EventCard } from '../types';
import { formatRange } from '../format';
import { AvatarStack } from './Avatar';
import { DateLeaf } from './DateLeaf';

/** "Sắp diễn ra": events open for sign-up, soonest first, each a call to sign up. */
export function Upcoming({ events }: { events: EventCard[] }) {
  if (!events.length) return null;
  const list = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return (
    <section aria-labelledby="upcoming" className="flex flex-col gap-3 px-1">
      <h2 id="upcoming" className="flex items-center gap-2.5 font-title text-lg">
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inset-0 animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
          <span className="relative size-2.5 rounded-full bg-ok" />
        </span>
        Sắp diễn ra
      </h2>
      <ul className="flex flex-col gap-2">
        {list.map((ev) => (
          <li key={ev.id} className="reveal">
            <Link
              href={`/events/${ev.slug}`}
              className="lift group flex items-center gap-3.5 rounded-[20px] border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-[0_10px_30px_-18px_rgb(15_17_21/0.35)] sm:gap-4 sm:p-4"
            >
              <DateLeaf iso={ev.startsAt} size="lg" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-title text-[1.0625rem] leading-snug text-balance">{ev.title}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted">
                  <span>{formatRange(ev.startsAt, ev.endsAt)}</span>
                  {ev.locationName && (
                    <span className="inline-flex min-w-0 items-center gap-0.5">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      {ev.locationName}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-[13px] font-semibold">
                  {!!ev.enrolled?.length && <AvatarStack names={ev.enrolled.map((p) => p.name)} />}
                  <span className="tabular">{ev.enrollCount ? `${ev.enrollCount} người đã đăng ký` : 'Chưa ai đăng ký, làm người đầu tiên'}</span>
                </span>
              </span>
              <span className="hidden min-h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary sm:inline-flex">
                Đăng ký
                <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
