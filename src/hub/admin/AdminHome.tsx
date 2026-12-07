'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { CalendarDays, Camera, Check, EyeOff, Pencil, Plus, ShieldCheck, Trash2, Unlink, Users, X } from 'lucide-react';
import { Button, Card, Segmented, SwitchRow, cx, inputCls, useConfirm, useToast } from '@/platform/ui/ui';
import type { AdminAccount, AdminEvent, AdminOverview, AdminPerson } from '../server/admin';
import type { HubSettings } from '../types';
import { KIND_LABEL } from '../types';
import { formatDate } from '../format';
import {
  addAdmin,
  addPerson,
  approveAccount,
  deletePerson,
  rejectAccount,
  removeAdmin,
  renamePerson,
  setShowAttendance,
  unlinkAccount,
  type Result,
} from '../server/actions';
import { SignOutButton } from '../components/auth';
import { Avatar } from '../components/Avatar';
import { usePlaceholderBackfill } from './usePlaceholderBackfill';

type Tab = 'events' | 'people' | 'accounts' | 'settings';

/** Run a server action, toast its error. Returns true on success. */
export function useAction() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result<object>>, okMsg?: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const r = await fn();
        if (!r.ok) toast(r.error, 'error');
        else if (okMsg) toast(okMsg, 'ok');
        resolve(r.ok);
      }),
    );
  return { pending, run };
}

export function AdminHome({ events, people, settings, accounts, admins, me }: AdminOverview) {
  const pending = accounts.filter((a) => a.status === 'pending').length;
  const [tab, setTab] = useState<Tab>(pending ? 'accounts' : 'events');
  usePlaceholderBackfill();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-4xl">Quản trị CLC</h1>
          <p className="truncate text-xs text-muted">{me}</p>
        </div>
        <SignOutButton />
      </div>
      {pending > 0 && tab !== 'accounts' && (
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-warn/10 px-4 text-left text-sm font-semibold hover:bg-warn/15"
        >
          <span className="size-2 rounded-full bg-warn" aria-hidden />
          {pending} tài khoản đang chờ duyệt →
        </button>
      )}
      <Segmented<Tab>
        label="Mục quản trị"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'events', label: 'Sự kiện' },
          { value: 'people', label: 'Thành viên' },
          { value: 'accounts', label: pending ? `Tài khoản (${pending})` : 'Tài khoản' },
          { value: 'settings', label: 'Cài đặt' },
        ]}
      />
      {tab === 'events' && <EventsTab events={events} />}
      {tab === 'people' && <PeopleTab people={people} />}
      {tab === 'accounts' && <AccountsTab accounts={accounts} />}
      {tab === 'settings' && (
        <>
          <SettingsTab settings={settings} />
          <AdminsCard admins={admins} me={me} />
        </>
      )}
    </div>
  );
}

function EventsTab({ events }: { events: AdminEvent[] }) {
  return (
    <div className="flex flex-col gap-3">
      <Link
        href="/admin/events/new"
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-on-primary shadow-[0_1px_0_rgb(0_0_0/0.25)] hover:bg-primary-hover"
      >
        <Plus className="size-5" aria-hidden />
        Thêm sự kiện
      </Link>
      {events.length === 0 && <p className="py-6 text-center text-muted">Chưa có sự kiện nào.</p>}
      <ul className="flex flex-col border-t border-line">
        {events.map((e) => {
          const cover = e.ownCover ?? e.photos.find((p) => p.id === e.coverPhotoId) ?? e.photos[0];
          return (
            <li key={e.id}>
              <Link href={`/admin/events/${e.id}`} className="flex items-center gap-3 border-b border-line py-2.5 hover:bg-surface/70 sm:px-2">
                <span className={cx('grid size-16 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2', cover && 'skeleton')}>
                  {cover ? (
                    <Image src={cover.thumbUrl} width={cover.width} height={cover.height} alt="" unoptimized className={cx('size-full', e.ownCover && e.coverFit === 'contain' ? 'object-contain' : 'object-cover')} />
                  ) : (
                    <CalendarDays className="size-6 text-muted" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-title text-lg leading-tight">{e.title}</span>
                  <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                    <span>{formatDate(e.startsAt)}</span>
                    <span>{KIND_LABEL[e.kind]}</span>
                    <span className="inline-flex items-center gap-1">
                      <Camera className="size-3.5" aria-hidden />
                      {e.photos.length}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden />
                      {e.attendees.length}
                    </span>
                    {!e.published && (
                      <span className="inline-flex items-center gap-1 font-semibold text-warn">
                        <EyeOff className="size-3.5" aria-hidden />
                        Đang ẩn
                      </span>
                    )}
                  </span>
                </span>
                <Pencil className="mr-2 size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PeopleTab({ people }: { people: AdminPerson[] }) {
  const ask = useConfirm();
  const { pending, run } = useAction();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => addPerson(name), `Đã thêm ${name.trim()}`)) setName('');
        }}
      >
        <label htmlFor="new-person" className="sr-only">
          Tên thành viên mới
        </label>
        <input id="new-person" className={inputCls} placeholder="Tên thành viên mới" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <Button type="submit" loading={pending} disabled={!name.trim()} icon={<Plus className="size-5" aria-hidden />}>
          Thêm
        </Button>
      </form>
      {people.length === 0 && <p className="py-6 text-center text-muted">Chưa có thành viên.</p>}
      <ul className="flex flex-col border-t border-line">
        {people.map((p) => (
          <li key={p.id} className="flex min-h-16 items-center gap-3 border-b border-line py-2 sm:px-2">
            <Avatar name={p.name} />
            {editing?.id === p.id ? (
              <form
                className="flex min-w-0 flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run(() => renamePerson(p.id, editing.name), 'Đã đổi tên')) setEditing(null);
                }}
              >
                <label htmlFor={`rn-${p.id}`} className="sr-only">
                  Tên mới
                </label>
                <input id={`rn-${p.id}`} autoFocus className={inputCls} value={editing.name} onChange={(e) => setEditing({ id: p.id, name: e.target.value })} maxLength={60} />
                <Button type="submit" size="sm" loading={pending}>
                  Lưu
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Hủy
                </Button>
              </form>
            ) : (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="text-xs text-muted">{p.eventCount} sự kiện</span>
                </span>
                <button type="button" aria-label={`Đổi tên ${p.name}`} className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-surface-2" onClick={() => setEditing({ id: p.id, name: p.name })}>
                  <Pencil className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Xóa ${p.name}`}
                  className="grid size-11 cursor-pointer place-items-center rounded-xl text-danger-fg hover:bg-danger/10"
                  onClick={async () => {
                    const message = p.eventCount ? `Người này sẽ bị gỡ khỏi ${p.eventCount} sự kiện.` : undefined;
                    if (await ask({ title: `Xóa ${p.name}?`, message, confirmLabel: 'Xóa', danger: true })) void run(() => deletePerson(p.id), `Đã xóa ${p.name}`);
                  }}
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATUS_LABEL: Record<AdminAccount['status'], string> = { new: 'Chưa chọn tên', pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' };

function AccountsTab({ accounts }: { accounts: AdminAccount[] }) {
  const ask = useConfirm();
  const { pending, run } = useAction();
  const order = { pending: 0, new: 1, rejected: 2, approved: 3 } as const;
  const list = [...accounts].sort((a, b) => order[a.status] - order[b.status]);
  if (!list.length) return <p className="py-6 text-center text-muted">Chưa ai đăng nhập bằng Google.</p>;
  return (
    <ul className="flex flex-col border-t border-line">
      {list.map((a) => {
        const label = a.displayName ?? a.email;
        return (
          <li key={a.userId} className="flex flex-wrap items-center gap-3 border-b border-line py-3 sm:px-2">
            {a.avatarUrl ? (
              <Image src={a.avatarUrl} alt="" width={40} height={40} unoptimized referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-full bg-surface-2 object-cover" />
            ) : (
              <Avatar name={label} />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{label}</span>
              <span className="block truncate text-xs text-muted">{a.email}</span>
              <span className="mt-0.5 block text-sm">
                <span className={a.status === 'pending' ? 'font-semibold text-warn' : 'text-muted'}>{STATUS_LABEL[a.status]}</span>
                {(a.person || a.requestedName) && (
                  <>
                    {' · '}
                    {a.status === 'approved' ? 'là ' : 'nhận là '}
                    <b>{a.person?.name ?? a.requestedName}</b>
                    {a.requestedName && !a.person && <span className="text-muted"> (tên mới)</span>}
                  </>
                )}
              </span>
            </span>
            <span className="flex gap-1.5">
              {a.status === 'pending' && (
                <>
                  <Button size="sm" variant="success" loading={pending} icon={<Check className="size-4" aria-hidden />} onClick={() => void run(() => approveAccount(a.userId), `Đã duyệt ${label}`)}>
                    Duyệt
                  </Button>
                  <Button size="sm" variant="ghost" disabled={pending} aria-label={`Từ chối ${label}`} icon={<X className="size-4" aria-hidden />} onClick={() => void run(() => rejectAccount(a.userId), 'Đã từ chối')}>
                    Từ chối
                  </Button>
                </>
              )}
              {a.status === 'approved' && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  icon={<Unlink className="size-4" aria-hidden />}
                  onClick={async () => {
                    if (await ask({ title: `Gỡ ${label} khỏi ${a.person?.name ?? 'thành viên'}?`, message: 'Người này sẽ phải chọn tên lại và chờ duyệt.', confirmLabel: 'Gỡ liên kết', danger: true }))
                      void run(() => unlinkAccount(a.userId), 'Đã gỡ liên kết');
                  }}
                >
                  Gỡ
                </Button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function AdminsCard({ admins, me }: { admins: string[]; me: string }) {
  const ask = useConfirm();
  const { pending, run } = useAction();
  const [email, setEmail] = useState('');
  return (
    <Card title="Quản trị viên">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">Ai đăng nhập Google bằng một trong các email này sẽ vào được trang quản trị.</p>
        <ul className="flex flex-col border-t border-line">
          {admins.map((e) => (
            <li key={e} className="flex min-h-12 items-center gap-2 border-b border-line">
              <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{e}</span>
              {e === me ? (
                <span className="px-2 text-xs text-muted">bạn</span>
              ) : (
                <button
                  type="button"
                  aria-label={`Gỡ quyền ${e}`}
                  className="grid size-11 cursor-pointer place-items-center rounded-xl text-danger-fg hover:bg-danger/10"
                  onClick={async () => {
                    if (await ask({ title: `Gỡ quyền quản trị của ${e}?`, confirmLabel: 'Gỡ quyền', danger: true })) void run(() => removeAdmin(e), 'Đã gỡ quyền');
                  }}
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (await run(() => addAdmin(email), `Đã thêm ${email.trim()}`)) setEmail('');
          }}
        >
          <label htmlFor="new-admin" className="sr-only">
            Email quản trị mới
          </label>
          <input id="new-admin" type="email" inputMode="email" autoComplete="off" className={inputCls} placeholder="email@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" loading={pending} disabled={!email.includes('@')} icon={<Plus className="size-5" aria-hidden />}>
            Thêm
          </Button>
        </form>
      </div>
    </Card>
  );
}

function SettingsTab({ settings }: { settings: HubSettings }) {
  const { pending, run } = useAction();
  return (
    <Card title="Hiển thị trên trang chủ">
      <SwitchRow
        label="Hiện lịch sử người tham dự"
        desc="Bật: trang chủ có mục “Lịch sử tham dự” và trang sự kiện hiện danh sách người tham dự. Tắt: ẩn hết. Mỗi sự kiện còn có công tắc riêng."
        checked={settings.showAttendance}
        disabled={pending}
        onChange={(v) => void run(() => setShowAttendance(v), v ? 'Đã bật hiển thị người tham dự' : 'Đã ẩn người tham dự')}
      />
    </Card>
  );
}
