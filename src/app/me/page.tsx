import Link from 'next/link';
import { Suspense, ViewTransition } from 'react';
import { ArrowRight, CalendarCheck2, Clock, ShieldCheck } from 'lucide-react';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { Alert, ToastProvider } from '@/platform/ui/ui';
import { getViewer } from '@/hub/server/account';
import { hubConfigured } from '@/hub/server/data';
import { formatDate } from '@/hub/format';
import { SignBar, Window } from '@/hub/components/SignBar';
import { GoogleButton, SignOutButton } from '@/hub/components/auth';
import { ClaimForm, WithdrawButton } from '@/hub/components/ClaimForm';
import { ViewerFace } from '@/hub/components/AccountNav';
import { DateLeaf } from '@/hub/components/DateLeaf';
import { MeSkeleton } from '@/hub/components/Skeletons';

export const metadata = { title: 'Tài khoản', robots: { index: false } };

const safeNext = (n: string | undefined) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null);

async function unclaimedPeople() {
  const db = supabaseAdmin();
  const [ppl, taken] = await Promise.all([
    db.from('clc_people').select('id,name'),
    db.from('clc_accounts').select('person_id').eq('status', 'approved').not('person_id', 'is', null),
  ]);
  if (ppl.error) throw new Error(ppl.error.message);
  const used = new Set(((taken.data ?? []) as { person_id: string }[]).map((t) => t.person_id));
  return ((ppl.data ?? []) as { id: string; name: string }[]).filter((p) => !used.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

async function myEvents(personId: string) {
  const { data, error } = await supabaseAdmin()
    .from('clc_event_enrollments')
    .select('checked_in_at,event:clc_events!inner(slug,title,starts_at,published)')
    .eq('person_id', personId)
    .eq('event.published', true);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { checked_in_at: string | null; event: { slug: string; title: string; starts_at: string } }[]).sort((a, b) =>
    b.event.starts_at.localeCompare(a.event.starts_at),
  );
}

async function Me({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (!hubConfigured()) return <Alert kind="warn">Chưa kết nối Supabase (thiếu biến môi trường).</Alert>;
  const v = await getViewer();

  if (!v) {
    return (
      <section className="mx-auto flex w-full max-w-sm flex-col gap-6 pt-6 text-center">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-5xl leading-none">Vào CLC</h1>
          <p className="text-pretty text-muted">Đăng nhập để đăng ký sự kiện sắp tới và check-in khi tới nơi. Lần đầu bạn sẽ chọn tên của mình trong nhóm.</p>
        </div>
        {sp.error === 'login' && <Alert kind="error">Đăng nhập chưa thành công, thử lại nhé.</Alert>}
        <GoogleButton next={next ? `/me?next=${encodeURIComponent(next)}` : '/me'} />
      </section>
    );
  }

  const [people, events] = await Promise.all([
    v.status === 'approved' ? Promise.resolve([]) : unclaimedPeople(),
    v.status === 'approved' && v.person ? myEvents(v.person.id) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-center gap-4">
        <ViewerFace v={v} size={64} />
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="font-display text-[2rem] leading-[1.05] text-balance break-words">{v.person?.name ?? v.name ?? 'Tài khoản'}</h1>
          <p className="mt-1 truncate text-sm text-muted">{v.email}</p>
          {v.isAdmin && (
            <Link href="/admin" className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="size-3.5" aria-hidden />
              Quản trị viên
            </Link>
          )}
        </div>
        <SignOutButton />
      </header>

      {(v.status === 'new' || v.status === 'rejected') && (
        <section aria-labelledby="claim" className="flex flex-col gap-4">
          <div>
            <h2 id="claim" className="font-title text-xl">
              Bạn là ai trong nhóm?
            </h2>
            <p className="mt-1 text-sm text-muted">Chọn tên của bạn để lịch sử tham dự được gộp về một chỗ. Admin sẽ xác nhận.</p>
          </div>
          {v.status === 'rejected' && <Alert kind="warn">Admin chưa duyệt lựa chọn trước đó. Hãy chọn lại hoặc nhắn admin.</Alert>}
          <ClaimForm people={people} />
        </section>
      )}

      {v.status === 'pending' && (
        <section className="flex items-start gap-4 rounded-[20px] bg-warn/10 p-5">
          <Clock className="mt-0.5 size-6 shrink-0 text-warn" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div>
              <h2 className="font-title text-lg">Đang chờ admin duyệt</h2>
              <p className="text-sm text-fg/80">
                Bạn nhận là <b>{v.person?.name ?? v.requestedName}</b>
                {v.requestedName && ' (thành viên mới)'}. Khi được duyệt, bạn đăng ký và check-in được ngay.
              </p>
            </div>
            <span>
              <WithdrawButton />
            </span>
          </div>
        </section>
      )}

      {v.status === 'approved' && (
        <section aria-labelledby="mine" className="flex flex-col gap-3">
          {next && (
            <Link href={next} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover">
              Tiếp tục
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          )}
          <h2 id="mine" className="font-title text-xl">
            Sự kiện của bạn
          </h2>
          {events.length === 0 ? (
            <p className="rounded-2xl bg-surface-2/60 p-6 text-center text-sm text-muted">Bạn chưa đăng ký sự kiện nào.</p>
          ) : (
            <ul className="settle flex flex-col">
              {events.map((e) => (
                <li key={e.event.slug}>
                  <Link href={`/events/${e.event.slug}`} className="flex items-center gap-3.5 rounded-2xl p-2.5 hover:bg-surface-2">
                    <DateLeaf iso={e.event.starts_at} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-title text-[1.0625rem]">{e.event.title}</span>
                      <span className="text-[13px] text-muted">{formatDate(e.event.starts_at)}</span>
                    </span>
                    {e.checked_in_at ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok-strong">
                        <CalendarCheck2 className="size-3.5" aria-hidden />
                        Đã check-in
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted">Đã đăng ký</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return (
    <ToastProvider>
      <Window>
        <SignBar />
        <main className="w-full flex-1 px-4 pb-10 pt-4 sm:px-8">
          <Suspense fallback={<MeSkeleton />}>
            <ViewTransition enter="rise" default="none">
              <Me searchParams={searchParams} />
            </ViewTransition>
          </Suspense>
        </main>
      </Window>
    </ToastProvider>
  );
}
