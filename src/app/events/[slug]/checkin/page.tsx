import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense, ViewTransition } from 'react';
import { CircleCheck, Clock, QrCode } from 'lucide-react';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { ToastProvider } from '@/platform/ui/ui';
import { getEvent } from '@/hub/server/data';
import { getViewer } from '@/hub/server/account';
import { verifyToken } from '@/hub/server/checkinToken';
import { formatRange } from '@/hub/format';
import { SignBar, Window } from '@/hub/components/SignBar';
import { DateLeaf } from '@/hub/components/DateLeaf';
import { GoogleButton } from '@/hub/components/auth';
import { CheckinButton } from '@/hub/components/CheckinButton';
import { ViewerFace } from '@/hub/components/AccountNav';
import { CheckinSkeleton } from '@/hub/components/Skeletons';

export const metadata = { title: 'Check-in', robots: { index: false } };

function Panel({ icon, tone = 'muted', title, children }: { icon: React.ReactNode; tone?: 'muted' | 'warn' | 'ok'; title: string; children?: React.ReactNode }) {
  const bg = { muted: 'bg-surface-2', warn: 'bg-warn/10', ok: 'bg-ok/15' }[tone];
  return (
    <div className={`flex flex-col items-center gap-3 rounded-[24px] p-6 text-center ${bg}`}>
      {icon}
      <h2 className="font-title text-xl text-balance">{title}</h2>
      {children}
    </div>
  );
}

async function Checkin({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ slug }, { t = '' }] = await Promise.all([params, searchParams]);
  const ev = await getEvent(slug);
  if (!ev) notFound();
  const here = `/events/${ev.slug}/checkin?t=${encodeURIComponent(t)}`;

  const sec = await supabaseAdmin().from('clc_events').select('checkin_secret').eq('id', ev.id).maybeSingle();
  const valid = !!sec.data && verifyToken((sec.data as { checkin_secret: string }).checkin_secret, ev.id, t);
  const v = await getViewer();

  let body: React.ReactNode;
  const mine =
    v?.status === 'approved' && v.person
      ? ((await supabaseAdmin().from('clc_event_enrollments').select('checked_in_at').eq('event_id', ev.id).eq('person_id', v.person.id).maybeSingle()).data as {
          checked_in_at: string | null;
        } | null)
      : null;

  if (mine?.checked_in_at) {
    body = (
      <Panel tone="ok" icon={<CircleCheck className="tv-pop size-16 text-ok-strong" aria-hidden />} title={`Chào ${v!.person!.name}, bạn đã check-in!`}>
        <p className="text-sm text-fg/80">Bạn đã có tên trong danh sách người tham dự. Chơi vui nhé.</p>
        <Link href={`/events/${ev.slug}`} className="font-semibold text-primary underline underline-offset-4">
          Xem trang sự kiện
        </Link>
      </Panel>
    );
  } else if (!valid) {
    body = (
      <Panel tone="warn" icon={<QrCode className="size-12 text-warn" aria-hidden />} title="Mã QR đã hết hạn">
        <p className="text-sm text-fg/80">Mã đổi mỗi phút. Hãy quét lại mã đang hiện trên màn hình check-in.</p>
      </Panel>
    );
  } else if (!v) {
    body = (
      <div className="flex flex-col gap-3">
        <GoogleButton next={here} />
        <p className="text-center text-sm text-muted">Đăng nhập để check-in. Lần đầu bạn sẽ chọn tên của mình trong nhóm.</p>
      </div>
    );
  } else if (v.status !== 'approved' || !v.person) {
    body =
      v.status === 'pending' ? (
        <Panel tone="warn" icon={<Clock className="size-12 text-warn" aria-hidden />} title="Đang chờ admin duyệt">
          <p className="text-sm text-fg/80">Nhờ admin tại chỗ duyệt tài khoản (Quản trị → Tài khoản), rồi tải lại trang này.</p>
        </Panel>
      ) : (
        <Link
          href={`/me?next=${encodeURIComponent(here)}`}
          className="flex min-h-14 items-center justify-center rounded-xl bg-primary px-5 text-lg font-semibold text-on-primary hover:bg-primary-hover"
        >
          Chọn tên của bạn trong nhóm
        </Link>
      );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
          <ViewerFace v={v} size={44} />
          <span className="min-w-0">
            <span className="block text-xs text-muted">Check-in với tên</span>
            <span className="block truncate font-title text-lg">{v.person.name}</span>
          </span>
        </div>
        <CheckinButton eventId={ev.id} token={t} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 pt-4">
      <header className="flex items-start gap-4">
        <DateLeaf iso={ev.startsAt} size="lg" />
        <div className="min-w-0 pt-1">
          <h1 className="font-display text-4xl leading-[1.02] text-balance">{ev.title}</h1>
          <p className="mt-1 text-sm text-muted">{formatRange(ev.startsAt, ev.endsAt)}</p>
        </div>
      </header>
      {body}
    </div>
  );
}

export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  return (
    <ToastProvider>
      <Window>
        <SignBar />
        <main className="w-full flex-1 px-4 pb-10 pt-4 sm:px-8">
          <Suspense fallback={<CheckinSkeleton />}>
            <ViewTransition enter="rise" default="none">
              <Checkin params={params} searchParams={searchParams} />
            </ViewTransition>
          </Suspense>
        </main>
      </Window>
    </ToastProvider>
  );
}
