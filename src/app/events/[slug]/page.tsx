import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CalendarDays, Camera, ChevronLeft, ExternalLink, MapPin, Users } from 'lucide-react';
import { getEvent } from '@/hub/server/data';
import { formatRange } from '@/hub/format';
import { Gallery } from '@/hub/components/Gallery';
import { RecapText } from '@/hub/components/RecapText';
import { KindBadge } from '@/hub/components/EventTimeline';
import { Avatar } from '@/hub/components/Avatar';
import { Spinner } from '@/platform/ui/ui';

export const metadata = { title: 'Sự kiện' };

async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await getEvent(slug);
  if (!ev) notFound();

  return (
    <article className="flex flex-col gap-6">
      <div className="relative -mx-4 overflow-hidden sm:mx-0 sm:rounded-3xl">
        {ev.cover ? (
          <Image
            src={ev.cover.url}
            width={ev.cover.width}
            height={ev.cover.height}
            alt={ev.cover.caption ?? `Ảnh bìa ${ev.title}`}
            unoptimized
            priority
            className="aspect-[16/9] w-full object-cover"
          />
        ) : (
          <div className="grid aspect-[16/9] w-full place-items-center bg-surface-2">
            <CalendarDays className="size-14 text-muted/50" aria-hidden />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/70 to-transparent p-4 pt-16">
          <KindBadge kind={ev.kind} />
          <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight">{ev.title}</h1>
        </div>
      </div>

      <dl className="grid gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
        <div className="flex items-start gap-3">
          <dt className="sr-only">Thời gian</dt>
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-moon" aria-hidden />
          <dd>
            <time dateTime={ev.startsAt}>{formatRange(ev.startsAt, ev.endsAt)}</time>
          </dd>
        </div>
        {ev.locationName && (
          <div className="flex items-start gap-3">
            <dt className="sr-only">Địa điểm</dt>
            <MapPin className="mt-0.5 size-5 shrink-0 text-moon" aria-hidden />
            <dd>
              {ev.locationUrl ? (
                <a href={ev.locationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline decoration-line underline-offset-4 hover:text-moon">
                  {ev.locationName}
                  <ExternalLink className="size-4" aria-hidden />
                  <span className="sr-only">(mở bản đồ)</span>
                </a>
              ) : (
                ev.locationName
              )}
            </dd>
          </div>
        )}
      </dl>

      {(ev.recap || ev.summary) && (
        <section aria-labelledby="recap" className="flex flex-col gap-3">
          <h2 id="recap" className="text-xl font-extrabold">
            Recap
          </h2>
          <RecapText text={ev.recap ?? ev.summary ?? ''} />
        </section>
      )}

      {ev.photos.length > 0 && (
        <section aria-labelledby="photos" className="flex flex-col gap-3">
          <h2 id="photos" className="flex items-center gap-2 text-xl font-extrabold">
            <Camera className="size-5 text-moon" aria-hidden />
            Ảnh <span className="text-base font-semibold text-muted">({ev.photos.length})</span>
          </h2>
          <Gallery photos={ev.photos} title={ev.title} />
        </section>
      )}

      {ev.attendees && ev.attendees.length > 0 && (
        <section aria-labelledby="people" className="flex flex-col gap-3">
          <h2 id="people" className="flex items-center gap-2 text-xl font-extrabold">
            <Users className="size-5 text-moon" aria-hidden />
            Người tham dự <span className="text-base font-semibold text-muted">({ev.attendees.length})</span>
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ev.attendees.map((a) => (
              <li key={a.id} className="flex min-h-14 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                <Avatar name={a.name} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.name}</span>
                  {a.note && <span className="block truncate text-xs font-semibold text-moon">{a.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 pt-3">
      <Link href="/" className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 text-sm font-semibold text-muted hover:text-fg">
        <ChevronLeft className="size-5" aria-hidden />
        CLC
      </Link>
      <Suspense fallback={<Spinner />}>
        <EventPage params={params} />
      </Suspense>
    </main>
  );
}
