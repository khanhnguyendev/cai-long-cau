'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CalendarDays, Camera, CalendarX2, MapPin, Trophy, Users } from 'lucide-react';
import { cx } from '@/platform/ui/cx';
import { KIND_LABEL, type EventCard, type EventKind } from '../types';
import { formatDate, yearOf } from '../format';
import { AvatarStack } from './Avatar';

type Filter = EventKind | 'all';

export function KindBadge({ kind }: { kind: EventKind }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
        kind === 'tournament' ? 'bg-moon/15 text-moon' : 'bg-surface-3 text-fg',
      )}
    >
      {kind === 'tournament' && <Trophy className="size-3.5" aria-hidden />}
      {KIND_LABEL[kind]}
    </span>
  );
}

function Card({ ev }: { ev: EventCard }) {
  return (
    <li>
      <Link
        href={`/events/${ev.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors duration-200 hover:bg-surface-2"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface-2">
          {ev.cover ? (
            <Image
              src={ev.cover.thumbUrl}
              width={ev.cover.width}
              height={ev.cover.height}
              alt={ev.cover.caption ?? `Ảnh ${ev.title}`}
              unoptimized
              loading="lazy"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
            />
          ) : (
            <div className="grid size-full place-items-center">
              <CalendarDays className="size-10 text-muted/60" aria-hidden />
            </div>
          )}
          <span className="absolute left-3 top-3">
            <KindBadge kind={ev.kind} />
          </span>
          {ev.photoCount > 0 && (
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
              <Camera className="size-3.5" aria-hidden />
              {ev.photoCount}
              <span className="sr-only"> ảnh</span>
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 className="text-lg font-bold leading-snug">{ev.title}</h3>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-4" aria-hidden />
              <time dateTime={ev.startsAt}>{formatDate(ev.startsAt)}</time>
            </span>
            {ev.locationName && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{ev.locationName}</span>
              </span>
            )}
          </p>
          {ev.summary && <p className="line-clamp-2 text-sm text-fg/90">{ev.summary}</p>}
          {ev.attendees && ev.attendees.length > 0 && (
            <div className="mt-auto flex items-center gap-2 pt-2 text-sm text-muted">
              <AvatarStack names={ev.attendees.map((a) => a.name)} />
              <span className="inline-flex items-center gap-1">
                <Users className="size-4" aria-hidden />
                {ev.attendees.length} người
              </span>
            </div>
          )}
        </div>
      </Link>
    </li>
  );
}

export function EventTimeline({ events }: { events: EventCard[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const kinds = useMemo(() => (Object.keys(KIND_LABEL) as EventKind[]).filter((k) => events.some((e) => e.kind === k)), [events]);
  const shown = filter === 'all' ? events : events.filter((e) => e.kind === filter);
  const byYear = useMemo(() => {
    const m = new Map<string, EventCard[]>();
    for (const e of shown) {
      const y = yearOf(e.startsAt);
      m.set(y, [...(m.get(y) ?? []), e]);
    }
    return [...m.entries()];
  }, [shown]);

  if (!events.length) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-8 text-center text-muted">
        <CalendarX2 className="size-8" aria-hidden />
        <p>Chưa có sự kiện nào. Quản trị có thể thêm ở trang Quản trị.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {kinds.length > 1 && (
        <div role="group" aria-label="Lọc theo loại" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {(['all', ...kinds] as Filter[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={cx(
                'min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors duration-150',
                filter === k ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-fg hover:bg-surface-2',
              )}
            >
              {k === 'all' ? `Tất cả (${events.length})` : KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}
      {byYear.map(([year, list]) => (
        <section key={year} aria-labelledby={`y-${year}`} className="flex flex-col gap-3">
          <h3 id={`y-${year}`} className="sticky top-0 z-10 -mx-1 bg-bg/85 px-1 py-1 text-sm font-bold uppercase tracking-wider text-muted backdrop-blur">
            {year} · {list.length} sự kiện
          </h3>
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((e) => (
              <Card key={e.id} ev={e} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
