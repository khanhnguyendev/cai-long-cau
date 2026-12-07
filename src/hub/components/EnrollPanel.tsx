import Link from 'next/link';
import { Suspense } from 'react';
import { CalendarClock, CircleCheck, Clock, Lock } from 'lucide-react';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { cx } from '@/platform/ui/cx';
import { Skeleton } from '@/platform/ui/ui';
import type { EventDetail } from '../types';
import { formatRange, isPast } from '../format';
import { getViewer } from '../server/account';
import { Avatar } from './Avatar';
import { GoogleButton } from './auth';
import { EnrollButton, EnrollCount, EnrollCountProvider } from './EnrollButton';

/** Whether the event page shows the sign-up block at all. */
export function showsEnroll(ev: EventDetail): boolean {
  return ev.enrollOpen || (ev.enrollCount > 0 && !ev.attendees?.length);
}

/** Per-viewer part: sign in → pick your name → sign up / cancel. Dynamic (reads the session). */
async function ViewerAction({ ev }: { ev: EventDetail }) {
  const v = await getViewer();
  const here = `/events/${ev.slug}`;
  const closed = !ev.enrollOpen || isPast(ev.enrollDeadline);

  if (!v) {
    if (closed) return null;
    return (
      <div className="flex flex-col gap-2">
        <GoogleButton next={here} />
        <p className="text-center text-xs text-muted">Đăng nhập để đăng ký tham gia.</p>
      </div>
    );
  }
  if (v.status !== 'approved' || !v.person) {
    const pending = v.status === 'pending';
    return (
      <Link
        href={`/me?next=${encodeURIComponent(here)}`}
        className="flex min-h-12 items-center gap-3 rounded-xl bg-warn/10 px-4 py-2 text-sm font-semibold text-fg hover:bg-warn/15"
      >
        <Clock className="size-5 shrink-0 text-warn" aria-hidden />
        {pending ? 'Tài khoản đang chờ admin duyệt, duyệt xong là đăng ký được.' : 'Chọn tên của bạn trong nhóm để đăng ký →'}
      </Link>
    );
  }

  const { data } = await supabaseAdmin()
    .from('clc_event_enrollments')
    .select('checked_in_at')
    .eq('event_id', ev.id)
    .eq('person_id', v.person.id)
    .maybeSingle();
  const mine = data as { checked_in_at: string | null } | null;
  if (mine?.checked_in_at) {
    return (
      <p className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ok/15 font-semibold text-ok-strong">
        <CircleCheck className="size-5" aria-hidden />
        Bạn đã check-in
      </p>
    );
  }
  if (closed && !mine) return null;
  return <EnrollButton eventId={ev.id} enrolled={!!mine} />;
}

/** "Đăng ký": status, deadline, who's coming, and the viewer's own button. */
export function EnrollPanel({ ev }: { ev: EventDetail }) {
  const people = ev.enrolled ?? [];
  const checked = people.filter((p) => p.checkedIn).length;
  return (
    <EnrollCountProvider>
      <section aria-labelledby="enroll" className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="enroll" className="flex items-center gap-2.5 font-title text-xl">
            {ev.enrollOpen ? (
              <span className="relative flex size-2.5" aria-hidden>
                <span className="absolute inset-0 animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
                <span className="relative size-2.5 rounded-full bg-ok" />
              </span>
            ) : (
              <Lock className="size-4 text-muted" aria-hidden />
            )}
            {ev.enrollOpen ? 'Đang mở đăng ký' : 'Đã đóng đăng ký'}
          </h2>
          <p className="text-sm font-semibold tabular">
            <EnrollCount count={ev.enrollCount} /> người đăng ký
            {checked > 0 && <span className="text-muted"> · {checked} đã tới</span>}
          </p>
        </div>

        {ev.enrollOpen && ev.enrollDeadline && (
          <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted">
            <CalendarClock className="size-4" aria-hidden />
            Hạn chót: <time dateTime={ev.enrollDeadline}>{formatRange(ev.enrollDeadline, null)}</time>
          </p>
        )}

        {people.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {people.map((p) => (
              <li
                key={p.id}
                className={cx(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-semibold',
                  p.checkedIn ? 'bg-ok/15 text-ok-strong' : 'bg-surface-2',
                )}
              >
                <Avatar name={p.name} size="xs" />
                {p.name}
                {p.checkedIn && <CircleCheck className="size-3.5" aria-label="đã check-in" />}
              </li>
            ))}
          </ul>
        )}

        <Suspense fallback={<Skeleton className="h-14" />}>
          <ViewerAction ev={ev} />
        </Suspense>
      </section>
    </EnrollCountProvider>
  );
}
