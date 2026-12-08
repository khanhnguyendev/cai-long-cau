import Link from 'next/link';
import { Suspense, ViewTransition } from 'react';
import { ArrowRight, Moon, Trophy } from 'lucide-react';
import { APPS, type ClcApp } from '@/apps/registry';
import { connection } from 'next/server';
import { liveFromApps } from '@/apps/live';
import { getHomeData, getLiveEvents } from '@/hub/server/data';
import { LiveNow } from '@/hub/components/LiveNow';
import { EventTimeline } from '@/hub/components/EventTimeline';
import { AttendanceHistory } from '@/hub/components/AttendanceHistory';
import { HubTabs } from '@/hub/components/HubTabs';
import { Window } from '@/hub/components/SignBar';
import { AccountNav } from '@/hub/components/AccountNav';
import { Upcoming } from '@/hub/components/Upcoming';
import { NavSkeleton } from '@/hub/components/Skeletons';
import { cx } from '@/platform/ui/cx';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'CLC · Cái Lồng Câu' },
  alternates: { canonical: '/' },
};

const ICONS: Record<ClcApp['icon'], typeof Moon> = { moon: Moon, trophy: Trophy };

/** Each app owns a colour space. A live app's space is big and opens with a morph into the app. */
function AppSpace({ app }: { app: ClcApp }) {
  const Icon = ICONS[app.icon];
  const space = `space-${app.id === 'werewolf' ? 'werewolf' : 'badminton'}`;
  if (app.status === 'live') {
    return (
      <ViewTransition name={`space-${app.id}`} share="morph" default="none">
        <Link href={app.href} title={app.tagline} className={cx('space group flex min-h-48 flex-col justify-between rounded-[20px] p-5 sm:min-h-56 sm:p-6', space)}>
          <Icon className="size-5 opacity-75" aria-hidden />
          <span>
            <span className="block font-display text-[2.5rem] sm:text-5xl">{app.name}</span>
            <span className="mt-1 block max-w-[34ch] text-sm opacity-75">{app.tagline}</span>
          </span>
          <span className="space-pill inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-4 text-sm font-semibold">
            {app.cta}
            <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
          </span>
        </Link>
      </ViewTransition>
    );
  }
  return (
    <div className={cx('space flex min-h-[4.5rem] items-center gap-3 rounded-[20px] px-5 py-3', space)} aria-disabled="true" title={app.tagline}>
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-title leading-tight">{app.name}</span>
        <span className="line-clamp-2 block text-[13px] leading-snug opacity-75">{app.tagline}</span>
      </span>
      <span className="shrink-0 rounded-full bg-white/55 px-2.5 py-1 text-xs font-semibold">Sắp có</span>
    </div>
  );
}

/** Read per request (the rest of the page is cached): events in progress first, then apps by latest activity. */
async function Live() {
  await connection();
  const [events, apps] = await Promise.all([getLiveEvents().catch(() => []), liveFromApps()]);
  // a handful at most: the block leads the page, the apps must stay in view
  return <LiveNow items={[...events, ...apps.sort((a, b) => b.at.localeCompare(a.at))].slice(0, 5)} />;
}

export default async function Hub() {
  const data = await getHomeData();
  const showPeople = !!data.people && data.people.length > 0;

  const home = (
    <div className="flex flex-1 flex-col gap-8 px-3 pb-4 pt-2 sm:px-6">
      <h1 className="sr-only">CLC · Cái Lồng Câu: chơi cùng nhau, nhớ cùng nhau</h1>
      <Suspense fallback={null}>
        <Live />
      </Suspense>
      <section aria-labelledby="apps" className="flex flex-col gap-2.5">
        <h2 id="apps" className="sr-only">
          Ứng dụng
        </h2>
        {APPS.map((a) => (
          <AppSpace key={a.id} app={a} />
        ))}
      </section>

      <Upcoming events={data.events.filter((e) => e.enrollOpen)} />

      <section aria-labelledby="history" className="flex flex-col gap-3 px-1">
        <h2 id="history" className="font-title text-lg">
          Hành trình của nhóm
        </h2>
        {data.configured ? (
          <EventTimeline events={data.events} />
        ) : (
          <p className="rounded-2xl bg-surface-2/60 p-6 text-center text-sm text-muted">Chưa kết nối Supabase (thiếu biến môi trường), nên chưa có lịch sử sự kiện.</p>
        )}
      </section>

      <footer className="mt-auto flex items-center justify-between gap-3 border-t border-line px-1 pt-4 text-sm text-muted">
        <span className="min-w-0 text-[13px] leading-snug">Cái Lồng Câu · chơi cùng nhau, nhớ cùng nhau</span>
        <Suspense fallback={<NavSkeleton />}>
          <AccountNav />
        </Suspense>
      </footer>
    </div>
  );

  const members = showPeople ? (
    <section aria-labelledby="attendance" className="flex flex-col gap-4 px-3 pb-6 pt-2 sm:px-6">
      <h2 id="attendance" className="px-1 font-title text-lg">
        Lịch sử tham dự
      </h2>
      <AttendanceHistory people={data.people!} events={data.events.filter((e) => !!e.attendees?.length)} />
    </section>
  ) : (
    <div className="mx-3 mb-6 mt-2 rounded-2xl bg-surface-2/60 p-8 text-center text-sm text-muted sm:mx-6">Chưa có lịch sử tham dự để hiển thị.</div>
  );

  return (
    <Window>
      <HubTabs home={home} members={members} />
    </Window>
  );
}
