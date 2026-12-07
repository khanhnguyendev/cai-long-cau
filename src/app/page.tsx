import Link from 'next/link';
import { ChevronRight, History, Moon, Settings2, Trophy, Users } from 'lucide-react';
import { APPS, type ClcApp } from '@/apps/registry';
import { getHomeData } from '@/hub/server/data';
import { EventTimeline } from '@/hub/components/EventTimeline';
import { AttendanceHistory } from '@/hub/components/AttendanceHistory';

const ICONS: Record<ClcApp['icon'], typeof Moon> = { moon: Moon, trophy: Trophy };

function AppTile({ app }: { app: ClcApp }) {
  const Icon = ICONS[app.icon];
  const live = app.status === 'live';
  const inner = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-3">
        <Icon className={live ? 'size-6 text-moon' : 'size-6 text-muted'} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-tight">{app.name}</span>
        <span className="block truncate text-xs text-muted">{live ? 'Mở app' : 'Sắp có'}</span>
      </span>
      {live && <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />}
    </>
  );
  const cls = 'flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface p-3';
  return live ? (
    <Link href={app.href} className={`${cls} transition-colors duration-200 hover:bg-surface-2`} title={app.tagline}>
      {inner}
    </Link>
  ) : (
    <div className={`${cls} opacity-60`} aria-disabled="true" title={app.tagline}>
      {inner}
    </div>
  );
}

function SectionTitle({ id, icon: Icon, children, aside }: { id: string; icon: typeof Moon; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2 text-xl font-extrabold">
        <Icon className="size-5 text-moon" aria-hidden />
        {children}
      </h2>
      {aside}
    </div>
  );
}

export default async function Hub() {
  const data = await getHomeData();
  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 pt-10">
      <header className="text-center">
        <h1 className="text-4xl font-extrabold tracking-tight">CLC</h1>
        <p className="mt-1 text-muted">Cái Lồng Câu · chơi cùng nhau, nhớ cùng nhau</p>
      </header>

      <section aria-labelledby="apps" className="flex flex-col gap-3">
        <h2 id="apps" className="sr-only">
          Ứng dụng
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {APPS.map((a) => (
            <AppTile key={a.id} app={a} />
          ))}
        </div>
      </section>

      <section aria-labelledby="history" className="flex flex-col gap-4">
        <SectionTitle id="history" icon={History}>
          Hành trình của nhóm
        </SectionTitle>
        {data.configured ? (
          <EventTimeline events={data.events} />
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
            Chưa kết nối Supabase (thiếu biến môi trường), nên chưa có lịch sử sự kiện.
          </p>
        )}
      </section>

      {data.people && data.people.length > 0 && (
        <section aria-labelledby="attendance" className="flex flex-col gap-4">
          <SectionTitle id="attendance" icon={Users} aside={<span className="text-sm text-muted">{data.people.length} thành viên</span>}>
            Lịch sử tham dự
          </SectionTitle>
          <AttendanceHistory people={data.people} totalEvents={data.events.filter((e) => e.attendees !== null).length} />
        </section>
      )}

      <footer className="mt-auto flex justify-center pt-4">
        <Link href="/admin" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-muted hover:text-fg">
          <Settings2 className="size-4" aria-hidden />
          Quản trị
        </Link>
      </footer>
    </main>
  );
}
