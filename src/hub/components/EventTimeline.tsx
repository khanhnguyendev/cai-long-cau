'use client';
import Link from 'next/link';
import { useMemo, useState, ViewTransition } from 'react';
import { CalendarDays, Camera, MapPin, Trophy } from 'lucide-react';
import { cx } from '@/platform/ui/cx';
import { LoadMore, useIncremental } from '@/platform/ui/ui';
import { FadeImage } from './FadeImage';
import { KIND_LABEL, type EventCard, type EventKind } from '../types';
import { formatDate, yearOf } from '../format';
import { AvatarStack } from './Avatar';
import { DateLeaf } from './DateLeaf';

type Filter = EventKind | 'all';

export function KindBadge({ kind, onPhoto }: { kind: EventKind; onPhoto?: boolean }) {
  const tour = kind === 'tournament';
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 font-medium', tour ? 'text-bt-ink' : onPhoto ? 'text-white' : 'text-fg/80')}>
      {tour && <Trophy className="size-3.5" aria-hidden />}
      {KIND_LABEL[kind]}
    </span>
  );
}

function Row({ ev }: { ev: EventCard }) {
  const people = ev.attendees?.length ?? 0;
  return (
    <li className="reveal">
      <Link href={`/events/${ev.slug}`} className="lift group flex items-start gap-3.5 rounded-2xl p-2.5 transition-colors duration-150 hover:bg-surface-2 sm:gap-4 sm:p-3">
        <ViewTransition name={`leaf-${ev.slug}`} share="morph" default="none">
          <DateLeaf iso={ev.startsAt} />
        </ViewTransition>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <time dateTime={ev.startsAt} className="sr-only">
            {formatDate(ev.startsAt)}
          </time>
          <h3 className="font-title text-[1.0625rem] leading-snug text-balance">{ev.title}</h3>
          <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted">
            <KindBadge kind={ev.kind} />
            {ev.locationName && (
              <span className="inline-flex min-w-0 items-center gap-0.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {ev.locationName}
              </span>
            )}
          </p>
          {ev.summary && <p className="mt-1 line-clamp-2 max-w-[60ch] text-sm text-fg/80">{ev.summary}</p>}
          {(people > 0 || ev.photoCount > 0) && (
            <p className="mt-2 flex items-center gap-2 text-[13px] text-muted">
              {people > 0 && <AvatarStack names={ev.attendees!.map((a) => a.name)} />}
              <span className="whitespace-nowrap tabular">
                {people > 0 && `${people} người`}
                {people > 0 && ev.photoCount > 0 && ' · '}
                {ev.photoCount > 0 && `${ev.photoCount} ảnh`}
              </span>
            </p>
          )}
        </div>
        <div className={cx('relative size-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-surface-2 sm:h-24 sm:w-32', ev.cover && 'skeleton')}>
          {ev.cover ? (
            <ViewTransition name={`cover-${ev.slug}`} share="morph" default="none">
              <FadeImage
                src={ev.cover.thumbUrl}
                lqip={ev.cover.placeholder}
                width={ev.cover.width}
                height={ev.cover.height}
                alt={ev.cover.caption ?? `Ảnh ${ev.title}`}
                unoptimized
                loading="lazy"
                className={cx(
                  'size-full transition-transform duration-500 ease-out group-hover:scale-[1.05] motion-reduce:transition-none',
                  ev.coverFit === 'contain' ? 'object-contain' : 'object-cover',
                )}
              />
            </ViewTransition>
          ) : (
            <span className="grid size-full place-items-center bg-gradient-to-br from-surface-2 to-surface-3 text-muted" aria-hidden>
              <Camera className="size-6 opacity-50" />
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

export function EventTimeline({ events }: { events: EventCard[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const kinds = useMemo(() => (Object.keys(KIND_LABEL) as EventKind[]).filter((k) => events.some((e) => e.kind === k)), [events]);
  const shown = useMemo(() => (filter === 'all' ? events : events.filter((e) => e.kind === filter)), [events, filter]);
  // Long histories render a page at a time; the next page loads as you scroll near the end.
  const { count, hasMore, more } = useIncremental(shown.length, 12, filter);
  const yearTotals = useMemo(() => {
    const t = new Map<string, number>();
    for (const e of shown) t.set(yearOf(e.startsAt), (t.get(yearOf(e.startsAt)) ?? 0) + 1);
    return t;
  }, [shown]);
  const byYear = useMemo(() => {
    const m = new Map<string, EventCard[]>();
    for (const e of shown.slice(0, count)) {
      const y = yearOf(e.startsAt);
      m.set(y, [...(m.get(y) ?? []), e]);
    }
    return [...m.entries()];
  }, [shown, count]);

  if (!events.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface-2/60 px-6 py-12 text-center text-muted">
        <span className="grid size-12 place-items-center rounded-2xl bg-surface text-muted shadow-raised" aria-hidden>
          <CalendarDays className="size-6" />
        </span>
        <p className="font-title text-fg">Chưa có sự kiện nào.</p>
        <p className="text-sm">Quản trị có thể thêm ở trang Quản trị.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {kinds.length > 1 && (
        <div role="group" aria-label="Lọc theo loại" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {(['all', ...kinds] as Filter[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={cx(
                'min-h-11 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors duration-200',
                filter === k ? 'bg-fg text-bg' : 'bg-surface-2 text-fg/80 hover:bg-surface-3',
              )}
            >
              {k === 'all' ? `Tất cả (${events.length})` : KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}
      {byYear.map(([year, list]) => (
        <section key={year} aria-labelledby={`y-${year}`}>
          <h3 id={`y-${year}`} className="sticky top-0 z-10 -mx-1 flex items-baseline gap-2 bg-bg/90 px-1 py-2 backdrop-blur-md">
            <span className="font-display text-xl tabular">{year}</span>
            <span className="text-sm text-muted">{yearTotals.get(year) ?? list.length} sự kiện</span>
          </h3>
          <ul key={filter} className="settle -mx-2.5 flex flex-col gap-0.5 sm:-mx-3">
            {list.map((e) => (
              <Row key={e.id} ev={e} />
            ))}
          </ul>
        </section>
      ))}
      {hasMore && <LoadMore onVisible={more} label="Đang tải thêm sự kiện" />}
    </div>
  );
}
