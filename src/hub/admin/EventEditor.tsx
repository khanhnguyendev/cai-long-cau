'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CircleCheck, ExternalLink, ImagePlus, Link2, Pencil, Plus, QrCode, RefreshCw, Save, Search, Star, Trash2 } from 'lucide-react';
import { Alert, Button, Card, Field, Modal, SwitchRow, inputCls, useConfirm, useToast } from '@/platform/ui/ui';
import { cx } from '@/platform/ui/cx';
import { supabaseBrowser } from '@/platform/client/supabaseBrowser';
import type { AdminEvent, AdminPerson } from '../server/admin';
import { ACTIVITY_KINDS, ACTIVITY_KIND_LABEL, EVENT_KINDS, KIND_LABEL, type ActivityKind, type ActivityView, type EventKind, type PhotoView } from '../types';
import { formatActivityTime, formatRange, toLocalInput } from '../format';
import {
  addPerson,
  addPhotos,
  createCoverUploadTarget,
  deleteActivity,
  createUploadTargets,
  deleteEvent,
  deletePhoto,
  moveActivity,
  movePhoto,
  removeEnrollment,
  removeOwnCover,
  saveActivity,
  saveEvent,
  setEnrollment,
  setAttendees,
  setCover,
  setCoverFit,
  setOwnCover,
  updatePhotoCaption,
} from '../server/actions';
import { outputFormat, prepareImage } from './images';
import { useAction } from './AdminHome';
import { Avatar } from '../components/Avatar';
import { Lqip } from '../components/FadeImage';
import { ACTIVITY_ICON } from '../components/ActivityList';

const BUCKET = 'clc-media';

export function EventEditor({ event, people }: { event: AdminEvent | null; people: AdminPerson[] }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-4xl">{event ? 'Sửa sự kiện' : 'Sự kiện mới'}</h1>
        {event?.published && (
          <Link href={`/events/${event.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-primary underline">
            Xem trang công khai
            <ExternalLink className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <InfoForm event={event} />
      {event ? (
        <>
          <Activities event={event} />
          <Enrollment event={event} />
          <OwnCover event={event} />
          <Photos event={event} />
          <Attendees event={event} people={people} />
          <DangerZone event={event} />
        </>
      ) : (
        <Alert kind="info">Lưu thông tin trước, sau đó thêm ảnh và người tham dự.</Alert>
      )}
    </div>
  );
}

// ---- info ----------------------------------------------------------------------
function InfoForm({ event }: { event: AdminEvent | null }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [f, setF] = useState({
    title: event?.title ?? '',
    slug: event?.slug ?? '',
    kind: (event?.kind ?? 'event') as EventKind,
    startsAt: toLocalInput(event?.startsAt ?? null),
    endsAt: toLocalInput(event?.endsAt ?? null),
    locationName: event?.locationName ?? '',
    locationUrl: event?.locationUrl ?? '',
    summary: event?.summary ?? '',
    recap: event?.recap ?? '',
    showAttendees: event?.showAttendees ?? true,
    published: event?.published ?? true,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  return (
    <Card title="Thông tin">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          let created: { id: string } | null = null;
          void run(async () => {
            const r = await saveEvent({ id: event?.id ?? null, ...f, slug: event ? f.slug : undefined });
            if (r.ok) {
              created = r;
              set('slug', r.slug);
            }
            return r;
          }, 'Đã lưu').then((ok) => {
            if (ok && !event && created) router.replace(`/admin/events/${(created as { id: string }).id}`);
          });
        }}
      >
        <Field id="ev-title" label="Tên sự kiện">
          <input id="ev-title" required maxLength={120} className={inputCls} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="VD: Giải cầu lông mùa đông 2026" />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Loại</legend>
          <div className="flex flex-wrap gap-2">
            {EVENT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={f.kind === k}
                onClick={() => set('kind', k)}
                className={cx(
                  'min-h-11 cursor-pointer rounded-xl border px-4 text-sm font-semibold',
                  f.kind === k ? 'border-fg bg-fg text-bg' : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ev-start" label="Bắt đầu" hint="Giờ Việt Nam">
            <input id="ev-start" type="datetime-local" required className={inputCls} value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
          </Field>
          <Field id="ev-end" label="Kết thúc (không bắt buộc)">
            <input id="ev-end" type="datetime-local" className={inputCls} value={f.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ev-loc" label="Địa điểm">
            <input id="ev-loc" maxLength={160} className={inputCls} value={f.locationName} onChange={(e) => set('locationName', e.target.value)} placeholder="VD: Sân cầu lông Phú Thọ" />
          </Field>
          <Field id="ev-map" label="Link bản đồ" hint="Dán link Google Maps (không bắt buộc)">
            <input id="ev-map" type="url" inputMode="url" maxLength={500} className={inputCls} value={f.locationUrl} onChange={(e) => set('locationUrl', e.target.value)} placeholder="https://maps.app.goo.gl/…" />
          </Field>
        </div>
        <Field id="ev-sum" label="Tóm tắt một dòng" hint={`${f.summary.length}/300 · hiện trên thẻ ở trang chủ`}>
          <input id="ev-sum" maxLength={300} className={inputCls} value={f.summary} onChange={(e) => set('summary', e.target.value)} />
        </Field>
        <Field id="ev-recap" label="Recap" hint="Dòng trống = đoạn mới · dòng bắt đầu bằng “- ” = gạch đầu dòng · “## ” = tiêu đề nhỏ">
          <textarea id="ev-recap" rows={8} maxLength={20000} className={cx(inputCls, 'min-h-40 py-3 leading-relaxed')} value={f.recap} onChange={(e) => set('recap', e.target.value)} />
        </Field>
        {event && (
          <Field id="ev-slug" label="Đường dẫn" hint={`/events/${f.slug || '…'}`}>
            <input id="ev-slug" maxLength={60} className={inputCls} value={f.slug} onChange={(e) => set('slug', e.target.value)} />
          </Field>
        )}
        <SwitchRow label="Hiện người tham dự của sự kiện này" checked={f.showAttendees} onChange={(v) => set('showAttendees', v)} />
        <SwitchRow label="Công khai" desc="Tắt để ẩn sự kiện khỏi trang chủ (nháp)." checked={f.published} onChange={(v) => set('published', v)} />
        <Button type="submit" loading={pending} icon={<Save className="size-5" aria-hidden />}>
          {event ? 'Lưu thay đổi' : 'Tạo sự kiện'}
        </Button>
      </form>
    </Card>
  );
}

// ---- activities ----------------------------------------------------------------
/** The parts of an event (tournament, gala dinner…), each with its own time, venue and result. */
function Activities({ event }: { event: AdminEvent }) {
  const ask = useConfirm();
  const { pending, run } = useAction();
  const [editing, setEditing] = useState<ActivityView | 'new' | null>(null);
  const list = event.activities;
  const iconBtn = 'grid size-11 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <Card
      title={`Các hoạt động (${list.length})`}
      action={
        <Button size="sm" onClick={() => setEditing('new')} icon={<Plus className="size-4" aria-hidden />}>
          Thêm
        </Button>
      }
    >
      <p className="mb-3 text-sm text-muted">Các phần của sự kiện, mỗi phần có giờ, địa điểm và kết quả riêng. VD: Thi đấu cầu lông, Gala Dinner.</p>
      {list.length === 0 ? (
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line p-6 text-muted hover:border-line-strong hover:bg-surface-2"
        >
          <Plus className="size-6" aria-hidden />
          Thêm hoạt động đầu tiên
        </button>
      ) : (
        <ul className="flex flex-col border-t border-line">
          {list.map((a, i) => {
            const Icon = ACTIVITY_ICON[a.kind];
            return (
              <li key={a.id} className="flex items-center gap-2 border-b border-line py-2">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-fg/80" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{a.title}</p>
                  <p className="truncate text-xs text-muted tabular">
                    {formatActivityTime(a.startsAt, a.endsAt)}
                    {a.locationName && ` · ${a.locationName}`}
                  </p>
                  {(a.result || a.appId) && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-primary">
                      {a.appId && <Link2 className="size-3.5 shrink-0" aria-label={`Gắn với app ${a.appId}`} />}
                      {a.result}
                    </p>
                  )}
                </div>
                <button type="button" className={iconBtn} disabled={pending || i === 0} onClick={() => void run(() => moveActivity(event.id, a.id, -1))} aria-label={`Đưa “${a.title}” lên trước`}>
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} disabled={pending || i === list.length - 1} onClick={() => void run(() => moveActivity(event.id, a.id, 1))} aria-label={`Đưa “${a.title}” ra sau`}>
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} disabled={pending} onClick={() => setEditing(a)} aria-label={`Sửa “${a.title}”`}>
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={cx(iconBtn, 'hover:bg-danger/10 hover:text-danger-fg')}
                  disabled={pending}
                  aria-label={`Xóa “${a.title}”`}
                  onClick={async () => {
                    if (await ask({ title: `Xóa hoạt động “${a.title}”?`, confirmLabel: 'Xóa', danger: true })) void run(() => deleteActivity(event.id, a.id), 'Đã xóa hoạt động');
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Thêm hoạt động' : 'Sửa hoạt động'}>
        {editing !== null && (
          <ActivityForm key={editing === 'new' ? 'new' : editing.id} event={event} activity={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
        )}
      </Modal>
    </Card>
  );
}

function ActivityForm({ event, activity, onDone }: { event: AdminEvent; activity: ActivityView | null; onDone: () => void }) {
  const { pending, run } = useAction();
  const [f, setF] = useState({
    kind: (activity?.kind ?? 'badminton') as ActivityKind,
    title: activity?.title ?? '',
    startsAt: toLocalInput(activity?.startsAt ?? event.startsAt),
    endsAt: toLocalInput(activity?.endsAt ?? null),
    locationName: activity?.locationName ?? '',
    locationUrl: activity?.locationUrl ?? '',
    result: activity?.result ?? '',
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const id = activity?.id ?? 'new';

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => saveActivity(event.id, { id: activity?.id ?? null, ...f }), activity ? 'Đã lưu hoạt động' : 'Đã thêm hoạt động').then((ok) => ok && onDone());
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Loại</legend>
        <div className="flex flex-wrap gap-2">
          {ACTIVITY_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={f.kind === k}
              onClick={() => set('kind', k)}
              className={cx(
                'min-h-11 cursor-pointer rounded-xl border px-3 text-sm font-semibold',
                f.kind === k ? 'border-fg bg-fg text-bg' : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              {ACTIVITY_KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </fieldset>
      <Field id={`act-title-${id}`} label="Tên hoạt động">
        <input id={`act-title-${id}`} required maxLength={120} className={inputCls} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="VD: Thi đấu cầu lông" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`act-start-${id}`} label="Bắt đầu" hint="Giờ Việt Nam">
          <input id={`act-start-${id}`} type="datetime-local" required className={inputCls} value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
        </Field>
        <Field id={`act-end-${id}`} label="Kết thúc (không bắt buộc)">
          <input id={`act-end-${id}`} type="datetime-local" className={inputCls} value={f.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
        </Field>
      </div>
      <Field id={`act-loc-${id}`} label="Địa điểm">
        <input id={`act-loc-${id}`} maxLength={160} className={inputCls} value={f.locationName} onChange={(e) => set('locationName', e.target.value)} placeholder="VD: Sân cầu lông – cafe CAVAN" />
      </Field>
      <Field id={`act-map-${id}`} label="Link bản đồ" hint="Dán link Google Maps (không bắt buộc)">
        <input id={`act-map-${id}`} type="url" inputMode="url" maxLength={500} className={inputCls} value={f.locationUrl} onChange={(e) => set('locationUrl', e.target.value)} placeholder="https://maps.app.goo.gl/…" />
      </Field>
      <Field id={`act-result-${id}`} label="Kết quả (không bắt buộc)" hint={`${f.result.length}/300 · VD: Vô địch: Đội 2`}>
        <input id={`act-result-${id}`} maxLength={300} className={inputCls} value={f.result} onChange={(e) => set('result', e.target.value)} />
      </Field>
      {activity?.appId && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Link2 className="size-4" aria-hidden />
          Gắn với app <span className="font-semibold text-fg">{activity.appId}</span>
        </p>
      )}
      <Button type="submit" loading={pending} icon={<Save className="size-5" aria-hidden />}>
        {activity ? 'Lưu hoạt động' : 'Thêm hoạt động'}
      </Button>
    </form>
  );
}

// ---- own cover -----------------------------------------------------------------
/** Ảnh bìa riêng: a poster or logo used only as the cover, never shown in the gallery. */
function OwnCover({ event }: { event: AdminEvent }) {
  const ask = useConfirm();
  const toast = useToast();
  const { pending, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const cover = event.ownCover;

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const fmt = await outputFormat();
      const t = await createCoverUploadTarget(event.id, fmt.ext);
      if (!t.ok) throw new Error(t.error);
      const img = await prepareImage(file, fmt.mime);
      const sb = supabaseBrowser();
      const a = await sb.storage.from(BUCKET).uploadToSignedUrl(t.target.full.path, t.target.full.token, img.full, { contentType: fmt.mime });
      if (a.error) throw new Error(a.error.message);
      const b = await sb.storage.from(BUCKET).uploadToSignedUrl(t.target.thumb.path, t.target.thumb.token, img.thumb, { contentType: fmt.mime });
      if (b.error) throw new Error(b.error.message);
      await run(
        () =>
          setOwnCover(event.id, {
            id: t.target.id,
            path: t.target.full.path,
            thumbPath: t.target.thumb.path,
            width: img.width,
            height: img.height,
            placeholder: img.placeholder,
          }),
        'Đã đặt ảnh bìa riêng',
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Lỗi tải ảnh bìa', 'error');
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <Card
      title="Ảnh bìa riêng"
      action={
        cover ? (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" loading={uploading} disabled={pending} onClick={() => input.current?.click()} icon={<RefreshCw className="size-4" aria-hidden />}>
              Đổi ảnh
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={pending || uploading}
              icon={<Trash2 className="size-4" aria-hidden />}
              onClick={async () => {
                if (await ask({ title: 'Bỏ ảnh bìa riêng?', message: 'Ảnh bìa sẽ lấy lại từ album ảnh.', confirmLabel: 'Bỏ ảnh bìa', danger: true }))
                  void run(() => removeOwnCover(event.id), 'Đã bỏ ảnh bìa riêng');
              }}
            >
              Bỏ
            </Button>
          </div>
        ) : null
      }
    >
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="Chọn ảnh bìa riêng" onChange={(e) => void upload(e.target.files?.[0])} />
      <p className="mb-3 text-sm text-muted">
        Poster, logo… chỉ dùng làm ảnh đại diện ở trang chủ và đầu trang sự kiện, không hiện trong album. Để trống thì ảnh bìa lấy từ album.
      </p>
      {cover ? (
        <div className="flex flex-col gap-3">
          <div className="relative aspect-[16/10] overflow-hidden rounded-md bg-surface-2">
            {event.coverFit === 'contain' && cover.placeholder && <Lqip src={cover.placeholder} />}
            <Image
              src={cover.thumbUrl}
              width={cover.width}
              height={cover.height}
              alt="Ảnh bìa riêng"
              unoptimized
              className={cx('relative size-full', event.coverFit === 'contain' ? 'object-contain' : 'object-cover')}
            />
          </div>
          <SwitchRow
            label="Hiện trọn ảnh"
            desc="Cho logo, poster: không cắt ảnh cho vừa khung, phần trống phía sau là ảnh làm mờ."
            checked={event.coverFit === 'contain'}
            disabled={pending || uploading}
            onChange={(v) => void run(() => setCoverFit(event.id, v ? 'contain' : 'cover'), v ? 'Đã bật hiện trọn ảnh' : 'Đã tắt hiện trọn ảnh')}
          />
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => input.current?.click()}
          className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line p-8 text-muted hover:border-line-strong hover:bg-surface-2 disabled:cursor-wait"
        >
          <ImagePlus className="size-8" aria-hidden />
          {uploading ? 'Đang tải lên…' : 'Chọn ảnh bìa riêng'}
        </button>
      )}
    </Card>
  );
}

// ---- photos --------------------------------------------------------------------
function Photos({ event }: { event: AdminEvent }) {
  const ask = useConfirm();
  const toast = useToast();
  const { pending, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function upload(files: File[]) {
    if (!files.length) return;
    setProgress({ done: 0, total: files.length });
    let ok = 0;
    try {
      const fmt = await outputFormat();
      const sb = supabaseBrowser();
      for (let i = 0; i < files.length; i += 10) {
        const chunk = files.slice(i, i + 10);
        const t = await createUploadTargets(event.id, chunk.length, fmt.ext);
        if (!t.ok) throw new Error(t.error);
        const saved = [];
        for (let k = 0; k < chunk.length; k++) {
          const target = t.targets[k];
          try {
            const img = await prepareImage(chunk[k], fmt.mime);
            const a = await sb.storage.from(BUCKET).uploadToSignedUrl(target.full.path, target.full.token, img.full, { contentType: fmt.mime });
            if (a.error) throw new Error(a.error.message);
            const b = await sb.storage.from(BUCKET).uploadToSignedUrl(target.thumb.path, target.thumb.token, img.thumb, { contentType: fmt.mime });
            if (b.error) throw new Error(b.error.message);
            saved.push({ id: target.id, path: target.full.path, thumbPath: target.thumb.path, width: img.width, height: img.height, placeholder: img.placeholder });
          } catch (e) {
            toast(e instanceof Error ? e.message : `Lỗi ảnh ${chunk[k].name}`, 'error');
          }
          setProgress({ done: i + k + 1, total: files.length });
        }
        if (saved.length) {
          const r = await addPhotos(event.id, saved);
          if (!r.ok) throw new Error(r.error);
          ok += saved.length;
        }
      }
      if (ok) toast(`Đã tải lên ${ok} ảnh`, 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Lỗi tải ảnh', 'error');
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <Card
      title={`Ảnh (${event.photos.length})`}
      action={
        <Button size="sm" loading={!!progress} onClick={() => input.current?.click()} icon={<ImagePlus className="size-4" aria-hidden />}>
          Thêm ảnh
        </Button>
      }
    >
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" aria-label="Chọn ảnh để tải lên" onChange={(e) => void upload([...(e.target.files ?? [])])} />
      {progress && (
        <div className="mb-3" role="status" aria-live="polite">
          <div className="mb-1 text-sm text-muted">
            Đang xử lý và tải lên {progress.done}/{progress.total}…
          </div>
          <div className="h-2 overflow-hidden rounded-md bg-surface-3">
            <div className="bar-shine h-full bg-primary transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        </div>
      )}
      {event.photos.length === 0 && !progress && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line p-8 text-muted hover:border-line-strong hover:bg-surface-2"
        >
          <ImagePlus className="size-8" aria-hidden />
          Chọn ảnh từ máy (ảnh được thu nhỏ trước khi tải lên)
        </button>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {event.photos.map((p, i) => (
          <PhotoTile
            key={p.id}
            photo={p}
            isCover={!event.ownCover && (event.coverPhotoId ?? event.photos[0]?.id) === p.id}
            first={i === 0}
            last={i === event.photos.length - 1}
            busy={pending}
            onCover={() => void run(() => setCover(event.id, p.id), 'Đã đặt ảnh bìa')}
            onMove={(d) => void run(() => movePhoto(event.id, p.id, d))}
            onDelete={async () => (await ask({ title: 'Xóa ảnh này?', confirmLabel: 'Xóa', danger: true })) && void run(() => deletePhoto(p.id), 'Đã xóa ảnh')}
            onCaption={(c) => void run(() => updatePhotoCaption(p.id, c))}
          />
        ))}
      </ul>
    </Card>
  );
}

function PhotoTile({
  photo,
  isCover,
  first,
  last,
  busy,
  onCover,
  onMove,
  onDelete,
  onCaption,
}: {
  photo: PhotoView;
  isCover: boolean;
  first: boolean;
  last: boolean;
  busy: boolean;
  onCover: () => void;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
  onCaption: (c: string) => void;
}) {
  const [caption, setCaption] = useState(photo.caption ?? '');
  const iconBtn = 'grid size-10 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75 disabled:opacity-40';
  return (
    <li className="flex flex-col gap-1.5">
      <div className="relative aspect-square overflow-hidden rounded-md bg-surface-2">
        <Image src={photo.thumbUrl} width={photo.width} height={photo.height} alt={photo.caption ?? ''} unoptimized className="size-full object-cover" />
        {isCover && <span className="absolute left-1.5 top-1.5 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-fg shadow-sm backdrop-blur">Ảnh bìa</span>}
        <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
          <button type="button" className={iconBtn} disabled={busy || first} onClick={() => onMove(-1)} aria-label="Đưa ảnh lên trước">
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          {!isCover && (
            <button type="button" className={iconBtn} disabled={busy} onClick={onCover} aria-label="Đặt làm ảnh bìa">
              <Star className="size-4" aria-hidden />
            </button>
          )}
          <button type="button" className={cx(iconBtn, 'hover:bg-danger')} disabled={busy} onClick={onDelete} aria-label="Xóa ảnh">
            <Trash2 className="size-4" aria-hidden />
          </button>
          <button type="button" className={iconBtn} disabled={busy || last} onClick={() => onMove(1)} aria-label="Đưa ảnh ra sau">
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <label className="sr-only" htmlFor={`cap-${photo.id}`}>
        Chú thích ảnh
      </label>
      <input
        id={`cap-${photo.id}`}
        className={cx(inputCls, 'min-h-10 text-sm')}
        placeholder="Chú thích…"
        maxLength={200}
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        onBlur={() => caption !== (photo.caption ?? '') && onCaption(caption)}
      />
    </li>
  );
}

// ---- attendees -----------------------------------------------------------------
function Attendees({ event, people }: { event: AdminEvent; people: AdminPerson[] }) {
  const { pending, run } = useAction();
  const [sel, setSel] = useState<Map<string, string>>(() => new Map(event.attendees.map((a) => [a.id, a.note ?? ''])));
  const [q, setQ] = useState('');
  const [extra, setExtra] = useState<AdminPerson[]>([]);
  const all = useMemo(() => {
    const m = new Map<string, AdminPerson>();
    for (const p of [...people, ...extra]) m.set(p.id, p);
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [people, extra]);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const shown = q ? all.filter((p) => norm(p.name).includes(norm(q))) : all;
  const exact = all.some((p) => norm(p.name) === norm(q.trim()));
  const dirty =
    sel.size !== event.attendees.length || event.attendees.some((a) => !sel.has(a.id) || (sel.get(a.id) ?? '') !== (a.note ?? ''));

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Map(s);
      if (n.has(id)) n.delete(id);
      else n.set(id, '');
      return n;
    });

  return (
    <Card title={`Người tham dự (${sel.size})`}>
      {!event.showAttendees && (
        <div className="mb-3">
          <Alert kind="info">Danh sách đang ẩn trên trang công khai (công tắc ở phần Thông tin).</Alert>
        </div>
      )}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="att-q" className="sr-only">
          Tìm hoặc thêm thành viên
        </label>
        <input id="att-q" className={cx(inputCls, 'pl-10')} placeholder="Tìm hoặc thêm thành viên…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {q.trim() && !exact && (
        <Button
          variant="secondary"
          size="sm"
          className="mb-3"
          loading={pending}
          icon={<Plus className="size-4" aria-hidden />}
          onClick={async () => {
            const name = q.trim();
            let person: { id: string; name: string } | null = null;
            const ok = await run(async () => {
              const r = await addPerson(name);
              if (r.ok) person = r.person;
              return r;
            }, `Đã thêm ${name}`);
            if (ok && person) {
              const p = person as { id: string; name: string };
              setExtra((x) => [...x, { ...p, eventCount: 0 }]);
              setSel((s) => new Map(s).set(p.id, ''));
              setQ('');
            }
          }}
        >
          Thêm “{q.trim()}” làm thành viên mới
        </Button>
      )}
      <ul className="flex max-h-[28rem] flex-col gap-1 overflow-y-auto">
        {shown.map((p) => {
          const on = sel.has(p.id);
          return (
            <li key={p.id} className={cx('flex flex-wrap items-center gap-2 rounded-xl px-2 py-1', on && 'bg-primary/10')}>
              <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 accent-primary" checked={on} onChange={() => toggle(p.id)} />
                <Avatar name={p.name} size="sm" />
                <span className="truncate font-semibold">{p.name}</span>
              </label>
              {on && (
                <>
                  <label htmlFor={`note-${p.id}`} className="sr-only">
                    Ghi chú cho {p.name}
                  </label>
                  <input
                    id={`note-${p.id}`}
                    className={cx(inputCls, 'min-h-10 w-40 text-sm')}
                    placeholder="VD: Vô địch"
                    maxLength={60}
                    value={sel.get(p.id) ?? ''}
                    onChange={(e) => setSel((s) => new Map(s).set(p.id, e.target.value))}
                  />
                </>
              )}
            </li>
          );
        })}
        {shown.length === 0 && <li className="py-4 text-center text-sm text-muted">Không tìm thấy.</li>}
      </ul>
      <Button
        className="mt-3 w-full"
        disabled={!dirty}
        loading={pending}
        icon={<Save className="size-5" aria-hidden />}
        onClick={() => void run(() => setAttendees(event.id, [...sel].map(([personId, note]) => ({ personId, note }))), 'Đã lưu người tham dự')}
      >
        Lưu người tham dự
      </Button>
    </Card>
  );
}

// ---- enrollment & check-in ----------------------------------------------------
function Enrollment({ event }: { event: AdminEvent }) {
  const ask = useConfirm();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(event.enrollOpen);
  const [deadline, setDeadline] = useState(toLocalInput(event.enrollDeadline));
  const dirty = open !== event.enrollOpen || deadline !== toLocalInput(event.enrollDeadline);
  const checked = event.enrollments.filter((e) => e.checkedInAt).length;

  return (
    <Card
      title="Đăng ký & check-in"
      action={
        <Link
          href={`/admin/events/${event.id}/checkin`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-fg px-3 text-sm font-semibold text-bg hover:opacity-90"
        >
          <QrCode className="size-4" aria-hidden />
          QR check-in
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        <SwitchRow label="Mở đăng ký" desc="Thành viên đã đăng nhập bấm “Đăng ký tham gia” trên trang sự kiện." checked={open} onChange={setOpen} disabled={pending} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field id="ev-deadline" label="Hạn chót đăng ký (không bắt buộc)" hint="Giờ Việt Nam">
            <input id="ev-deadline" type="datetime-local" className={inputCls} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
          <Button loading={pending} disabled={!dirty} icon={<Save className="size-5" aria-hidden />} onClick={() => void run(() => setEnrollment(event.id, open, deadline), 'Đã lưu đăng ký')}>
            Lưu
          </Button>
        </div>
        <p className="text-sm text-muted">
          Check-in: mở mã QR trên điện thoại hoặc TV tại chỗ, mọi người quét để check-in. Ai check-in sẽ tự vào danh sách người tham dự.
        </p>
        <div>
          <h3 className="mb-1 text-sm font-semibold tabular">
            {event.enrollments.length} đăng ký · {checked} đã check-in
          </h3>
          {event.enrollments.length > 0 && (
            <ul className="flex flex-col border-t border-line">
              {event.enrollments.map((e) => (
                <li key={e.id} className="flex min-h-12 items-center gap-3 border-b border-line">
                  <Avatar name={e.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{e.name}</span>
                  {e.checkedInAt ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok-strong">
                      <CircleCheck className="size-4" aria-hidden />
                      {formatRange(e.checkedInAt, null).split(' · ')[1] ?? 'đã tới'}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">chưa tới</span>
                  )}
                  <button
                    type="button"
                    aria-label={`Xóa đăng ký của ${e.name}`}
                    className="grid size-11 cursor-pointer place-items-center rounded-xl text-danger-fg hover:bg-danger/10"
                    onClick={async () => {
                      if (await ask({ title: `Xóa đăng ký của ${e.name}?`, confirmLabel: 'Xóa', danger: true })) void run(() => removeEnrollment(event.id, e.id), 'Đã xóa');
                    }}
                  >
                    <Trash2 className="size-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

// ---- delete --------------------------------------------------------------------
function DangerZone({ event }: { event: AdminEvent }) {
  const ask = useConfirm();
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <Card title="Xóa sự kiện" className="border border-danger/50">
      <p className="mb-3 text-sm text-muted">Xóa vĩnh viễn sự kiện, toàn bộ {event.photos.length} ảnh và danh sách người tham dự.</p>
      <Button
        variant="danger"
        loading={pending}
        icon={<Trash2 className="size-5" aria-hidden />}
        onClick={async () => {
          if ((await ask({ title: `Xóa vĩnh viễn “${event.title}”?`, message: 'Toàn bộ ảnh và danh sách người tham dự cũng bị xóa.', confirmLabel: 'Xóa vĩnh viễn', danger: true })) && (await run(() => deleteEvent(event.id), 'Đã xóa sự kiện'))) router.replace('/admin');
        }}
      >
        Xóa sự kiện
      </Button>
    </Card>
  );
}
