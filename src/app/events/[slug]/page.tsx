import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { Suspense, ViewTransition } from 'react';
import { CalendarDays, Camera, ExternalLink, MapPin } from 'lucide-react';
import { getEvent } from '@/hub/server/data';
import { formatRange } from '@/hub/format';
import { Gallery } from '@/hub/components/Gallery';
import { RecapText } from '@/hub/components/RecapText';
import { KindBadge } from '@/hub/components/EventTimeline';
import { DateLeaf } from '@/hub/components/DateLeaf';
import { SignBar, Window } from '@/hub/components/SignBar';
import { Avatar, ToastProvider } from '@/platform/ui/ui';
import { cx } from '@/platform/ui/cx';
import { EnrollPanel, showsEnroll } from '@/hub/components/EnrollPanel';
import { EventSkeleton, NavSkeleton } from '@/hub/components/Skeletons';
import { AccountNav } from '@/hub/components/AccountNav';
import { Lqip } from '@/hub/components/FadeImage';
import { ActivityList } from '@/hub/components/ActivityList';
import { OG_BASE } from '@/platform/meta';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const ev = await getEvent(slug);
  if (!ev) return { title: 'Sự kiện' };
  const description = ev.summary ?? `${ev.title} · ${formatRange(ev.startsAt, ev.endsAt)}${ev.locationName ? ` · ${ev.locationName}` : ''}`;
  const images = ev.cover ? [{ url: ev.cover.url, width: ev.cover.width, height: ev.cover.height, alt: ev.title }] : undefined;
  return {
    title: ev.title,
    description,
    alternates: { canonical: `/events/${ev.slug}` },
    openGraph: { ...OG_BASE, type: 'article', title: ev.title, description, url: `/events/${ev.slug}`, ...(images && { images }) },
    twitter: { title: ev.title, description, ...(images && { images }) },
  };
}

function H2({ id, children, count }: { id: string; children: React.ReactNode; count?: number }) {
  return (
    <h2 id={id} className="flex items-center gap-2 font-title text-xl">
      {children}
      {count !== undefined && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-sm font-semibold text-muted tabular">{count}</span>}
    </h2>
  );
}

async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await getEvent(slug);
  if (!ev) notFound();

  return (
    <article className="flex flex-col gap-10">
      <header className="flex flex-col gap-5">
        <div className="flex items-start gap-4">
          <ViewTransition name={`leaf-${ev.slug}`} share="morph" default="none">
            <DateLeaf iso={ev.startsAt} size="lg" />
          </ViewTransition>
          <div className="min-w-0 flex-1 pt-1">
            <h1 className="font-display text-[2.25rem] leading-[1.02] text-balance sm:text-5xl">{ev.title}</h1>
            <p className="mt-2">
              <KindBadge kind={ev.kind} />
            </p>
          </div>
        </div>

        <dl className="grid gap-2 rounded-2xl bg-surface-2/70 p-4 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <dt className="sr-only">Thời gian</dt>
            <CalendarDays className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
            <dd className="font-medium">
              <time dateTime={ev.startsAt}>{formatRange(ev.startsAt, ev.endsAt)}</time>
            </dd>
          </div>
          {ev.locationName && (
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">Địa điểm</dt>
              <MapPin className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
              <dd>
                {ev.locationUrl ? (
                  <a href={ev.locationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
                    {ev.locationName}
                    <ExternalLink className="size-4" aria-hidden />
                    <span className="sr-only">(mở bản đồ)</span>
                  </a>
                ) : (
                  <span className="font-medium">{ev.locationName}</span>
                )}
              </dd>
            </div>
          )}
        </dl>

        {ev.cover ? (
          <span className="skeleton block rounded-[20px]">
          {ev.cover.placeholder && <Lqip src={ev.cover.placeholder} />}
          <ViewTransition name={`cover-${ev.slug}`} share="morph" default="none">
          <Image
            src={ev.cover.url}
            width={ev.cover.width}
            height={ev.cover.height}
            alt={ev.cover.caption ?? `Ảnh bìa ${ev.title}`}
            unoptimized
            priority
            className={cx('aspect-[16/10] w-full rounded-[20px]', ev.coverFit === 'contain' ? 'object-contain' : 'object-cover')}
          />
          </ViewTransition>
          </span>
        ) : null}
      </header>

      {showsEnroll(ev) && <EnrollPanel ev={ev} />}

      {ev.activities.length > 0 && (
        <section aria-labelledby="activities" className="reveal flex flex-col gap-4">
          <H2 id="activities" count={ev.activities.length}>
            Các hoạt động
          </H2>
          <ActivityList activities={ev.activities} />
        </section>
      )}

      {(ev.recap || ev.summary) && (
        <section aria-labelledby="recap" className="reveal flex flex-col gap-4">
          <H2 id="recap">Recap</H2>
          <div className="max-w-[65ch] text-[1.0625rem]">
            <RecapText text={ev.recap ?? ev.summary ?? ''} />
          </div>
        </section>
      )}

      {ev.attendees && ev.attendees.length > 0 && (
        <section aria-labelledby="people" className="reveal flex flex-col gap-4">
          <H2 id="people" count={ev.attendees.length}>
            Người tham dự
          </H2>
          <ul className="settle reveal-all grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-2 gap-y-5">
            {ev.attendees.map((a) => (
              <li key={a.id} className="flex flex-col items-center gap-1.5 text-center">
                <Avatar name={a.name} size="lg" />
                <span className="w-full truncate text-sm font-semibold">{a.name}</span>
                {a.note && <span className="-mt-1 max-w-full truncate rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{a.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {ev.photos.length > 0 && (
        <section aria-labelledby="photos" className="flex flex-col gap-4">
          <H2 id="photos" count={ev.photos.length}>
            <Camera className="size-5 text-muted" aria-hidden />
            Ảnh
          </H2>
          <Gallery photos={ev.photos} title={ev.title} />
        </section>
      )}
    </article>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <ToastProvider>
    <Window>
      <SignBar>
        <Suspense fallback={<NavSkeleton />}>
          <AccountNav />
        </Suspense>
      </SignBar>
      <main className="w-full flex-1 px-4 pb-10 pt-4 sm:px-8">
        <Suspense fallback={<EventSkeleton />}>
          <ViewTransition enter="rise" default="none">
            <EventPage params={params} />
          </ViewTransition>
        </Suspense>
      </main>
    </Window>
    </ToastProvider>
  );
}
