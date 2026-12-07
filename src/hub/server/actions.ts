'use server';
import { randomUUID } from 'node:crypto';
import { updateTag } from 'next/cache';
import { z } from 'zod';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { ACTIVITY_KINDS, EVENT_KINDS } from '../types';
import { fromLocalInput, slugify } from '../format';
import { requireAdmin } from './admin';
import { getViewer } from './account';
import { HUB_TAG, MEDIA_BUCKET, mediaUrl } from './data';
import { makeToken } from './checkinToken';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Every mutation: check admin, run, refresh the cached public pages. Errors come back as values. */
async function run<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    await requireAdmin();
    const out = await fn();
    updateTag(HUB_TAG);
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => i.message).join('; ') };
    return { ok: false, error: e instanceof Error ? e.message : 'Lỗi không xác định' };
  }
}

function must<T>(r: { data: T; error: { message: string; code?: string } | null }, what = 'Lỗi cơ sở dữ liệu'): T {
  if (r.error) {
    if (r.error.code === '23505') throw new Error(`${what}: bị trùng`);
    throw new Error(`${what}: ${r.error.message}`);
  }
  return r.data;
}

/** Like must(), for calls that always return a row. */
function one<T>(r: { data: T; error: { message: string; code?: string } | null }, what?: string): NonNullable<T> {
  const d = must(r, what);
  if (d === null || d === undefined) throw new Error(`${what ?? 'Lỗi'}: không có dữ liệu`);
  return d as NonNullable<T>;
}

const db = () => supabaseAdmin();
const uuid = z.string().uuid();

// ---- events --------------------------------------------------------------------
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((v) => (v === '' ? null : v));

const eventInput = z.object({
  id: uuid.nullable(),
  title: z.string().trim().min(1, 'Cần tên sự kiện').max(120),
  slug: z.string().trim().max(60).optional(),
  kind: z.enum(EVENT_KINDS),
  startsAt: z.string().min(1, 'Cần thời gian bắt đầu'),
  endsAt: z.string().optional(),
  locationName: optText(160),
  locationUrl: optText(500).refine((v) => v === null || /^https?:\/\//.test(v), 'Link địa điểm phải bắt đầu bằng http(s)://'),
  summary: optText(300),
  recap: optText(20000),
  showAttendees: z.boolean(),
  published: z.boolean(),
});
export type EventInput = z.input<typeof eventInput>;

async function uniqueSlug(base: string, selfId: string | null): Promise<string> {
  const root = base || 'su-kien';
  for (let i = 1; i < 50; i++) {
    const s = i === 1 ? root : `${root}-${i}`;
    const { data } = await db().from('clc_events').select('id').eq('slug', s).maybeSingle();
    if (!data || data.id === selfId) return s;
  }
  return `${root}-${randomUUID().slice(0, 6)}`;
}

export async function saveEvent(input: EventInput) {
  return run(async () => {
    const v = eventInput.parse(input);
    const startsAt = fromLocalInput(v.startsAt);
    if (!startsAt) throw new Error('Thời gian bắt đầu không hợp lệ');
    const endsAt = v.endsAt ? fromLocalInput(v.endsAt) : null;
    if (endsAt && endsAt < startsAt) throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu');
    const slug = await uniqueSlug(slugify(v.slug || `${v.title} ${startsAt.slice(0, 7)}`), v.id);
    const row = {
      slug,
      title: v.title,
      kind: v.kind,
      starts_at: startsAt,
      ends_at: endsAt,
      location_name: v.locationName,
      location_url: v.locationUrl,
      summary: v.summary,
      recap: v.recap,
      show_attendees: v.showAttendees,
      published: v.published,
      updated_at: new Date().toISOString(),
    };
    const saved = v.id
      ? one(await db().from('clc_events').update(row).eq('id', v.id).select('id,slug').single(), 'Không lưu được sự kiện')
      : one(await db().from('clc_events').insert(row).select('id,slug').single(), 'Không tạo được sự kiện');
    return { id: saved.id as string, slug: saved.slug as string };
  });
}

export async function deleteEvent(id: string) {
  return run(async () => {
    uuid.parse(id);
    const photos = must(await db().from('clc_event_photos').select('path,thumb_path').eq('event_id', id)) ?? [];
    const paths = photos.flatMap((p: { path: string; thumb_path: string }) => [p.path, p.thumb_path]);
    paths.push(...(await ownCoverPaths(id)));
    if (paths.length) await db().storage.from(MEDIA_BUCKET).remove(paths);
    must(await db().from('clc_events').delete().eq('id', id), 'Không xóa được sự kiện');
    return {};
  });
}

// ---- photos --------------------------------------------------------------------
const ALLOWED_EXT = ['webp', 'jpg'] as const;

/** Signed upload URLs (valid ~2h) for `count` photos: one full-size + one thumbnail object each. */
export async function createUploadTargets(eventId: string, count: number, ext: (typeof ALLOWED_EXT)[number]) {
  return run(async () => {
    uuid.parse(eventId);
    z.number().int().min(1).max(30).parse(count);
    z.enum(ALLOWED_EXT).parse(ext);
    const bucket = db().storage.from(MEDIA_BUCKET);
    const targets = [];
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      const full = one(await bucket.createSignedUploadUrl(`events/${eventId}/${id}.${ext}`), 'Không tạo được link upload');
      const thumb = one(await bucket.createSignedUploadUrl(`events/${eventId}/${id}_t.${ext}`), 'Không tạo được link upload');
      targets.push({ id, full: { path: full.path, token: full.token }, thumb: { path: thumb.path, token: thumb.token } });
    }
    return { targets };
  });
}

const photoInput = z.object({
  id: uuid,
  path: z.string(),
  thumbPath: z.string(),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  placeholder: z.string().max(2000).startsWith('data:image/').optional(),
});

export async function addPhotos(eventId: string, photos: z.input<typeof photoInput>[]) {
  return run(async () => {
    uuid.parse(eventId);
    const list = z.array(photoInput).min(1).max(30).parse(photos);
    for (const p of list) {
      const prefix = `events/${eventId}/${p.id}`;
      if (!p.path.startsWith(`${prefix}.`) || !p.thumbPath.startsWith(`${prefix}_t.`)) throw new Error('Đường dẫn ảnh không hợp lệ');
    }
    const last = must(
      await db().from('clc_event_photos').select('sort').eq('event_id', eventId).order('sort', { ascending: false }).limit(1),
    ) as { sort: number }[];
    let sort = (last[0]?.sort ?? 0) + 1;
    must(
      await db()
        .from('clc_event_photos')
        .insert(list.map((p) => ({ id: p.id, event_id: eventId, path: p.path, thumb_path: p.thumbPath, placeholder: p.placeholder ?? null, width: p.width, height: p.height, sort: sort++ }))),
      'Không lưu được ảnh',
    );
    return {};
  });
}

/** Photos uploaded before blurred previews existed (the admin page backfills them in the browser). */
export async function photosWithoutPlaceholder(): Promise<Result<{ photos: { id: string; thumbUrl: string }[] }>> {
  try {
    await requireAdmin();
    const rows = must(await db().from('clc_event_photos').select('id,thumb_path').is('placeholder', null).limit(200)) as { id: string; thumb_path: string }[];
    return { ok: true, photos: rows.map((r) => ({ id: r.id, thumbUrl: mediaUrl(r.thumb_path) })) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Lỗi không xác định' };
  }
}

const placeholderInput = z.array(z.object({ id: uuid, placeholder: z.string().max(2000).startsWith('data:image/') })).min(1).max(50);

export async function setPhotoPlaceholders(list: z.input<typeof placeholderInput>) {
  return run(async () => {
    for (const p of placeholderInput.parse(list)) {
      must(await db().from('clc_event_photos').update({ placeholder: p.placeholder }).eq('id', p.id).is('placeholder', null));
    }
    return {};
  });
}

export async function updatePhotoCaption(photoId: string, caption: string) {
  return run(async () => {
    uuid.parse(photoId);
    const c = optText(200).parse(caption);
    must(await db().from('clc_event_photos').update({ caption: c }).eq('id', photoId));
    return {};
  });
}

export async function deletePhoto(photoId: string) {
  return run(async () => {
    uuid.parse(photoId);
    const p = must(await db().from('clc_event_photos').select('path,thumb_path').eq('id', photoId).maybeSingle());
    if (!p) return {};
    must(await db().from('clc_event_photos').delete().eq('id', photoId), 'Không xóa được ảnh');
    await db().storage.from(MEDIA_BUCKET).remove([p.path, p.thumb_path]);
    return {};
  });
}

/** Move a photo one place earlier/later by swapping sort keys with its neighbour. */
export async function movePhoto(eventId: string, photoId: string, dir: -1 | 1) {
  return run(async () => {
    uuid.parse(eventId);
    uuid.parse(photoId);
    const rows = must(await db().from('clc_event_photos').select('id,sort').eq('event_id', eventId).order('sort')) as { id: string; sort: number }[];
    const i = rows.findIndex((r) => r.id === photoId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return {};
    // Re-number densely so equal sort keys can't make swaps no-ops.
    const order = rows.map((r) => r.id);
    [order[i], order[j]] = [order[j], order[i]];
    await Promise.all(order.map((id, k) => db().from('clc_event_photos').update({ sort: k + 1 }).eq('id', id)));
    return {};
  });
}

export async function setCover(eventId: string, photoId: string | null) {
  return run(async () => {
    uuid.parse(eventId);
    if (photoId) uuid.parse(photoId);
    must(await db().from('clc_events').update({ cover_photo_id: photoId }).eq('id', eventId));
    return {};
  });
}

// ---- own cover (Ảnh bìa riêng: not one of the photos) --------------------------
const NO_OWN_COVER = { cover_path: null, cover_thumb_path: null, cover_width: null, cover_height: null, cover_placeholder: null };

async function ownCoverPaths(eventId: string): Promise<string[]> {
  const r = must(await db().from('clc_events').select('cover_path,cover_thumb_path').eq('id', eventId).maybeSingle()) as {
    cover_path: string | null;
    cover_thumb_path: string | null;
  } | null;
  return [r?.cover_path, r?.cover_thumb_path].filter((p): p is string => !!p);
}

/** Signed upload URLs (valid ~2h) for a new own cover: one full-size + one thumbnail object. */
export async function createCoverUploadTarget(eventId: string, ext: (typeof ALLOWED_EXT)[number]) {
  return run(async () => {
    uuid.parse(eventId);
    z.enum(ALLOWED_EXT).parse(ext);
    const bucket = db().storage.from(MEDIA_BUCKET);
    const id = randomUUID();
    const full = one(await bucket.createSignedUploadUrl(`events/${eventId}/cover-${id}.${ext}`), 'Không tạo được link upload');
    const thumb = one(await bucket.createSignedUploadUrl(`events/${eventId}/cover-${id}_t.${ext}`), 'Không tạo được link upload');
    return { target: { id, full: { path: full.path, token: full.token }, thumb: { path: thumb.path, token: thumb.token } } };
  });
}

/** Use an uploaded image as the event's own cover; the previous own cover's files are deleted. */
export async function setOwnCover(eventId: string, cover: z.input<typeof photoInput>) {
  return run(async () => {
    uuid.parse(eventId);
    const c = photoInput.parse(cover);
    const prefix = `events/${eventId}/cover-${c.id}`;
    if (!c.path.startsWith(`${prefix}.`) || !c.thumbPath.startsWith(`${prefix}_t.`)) throw new Error('Đường dẫn ảnh không hợp lệ');
    const old = await ownCoverPaths(eventId);
    must(
      await db()
        .from('clc_events')
        .update({ cover_path: c.path, cover_thumb_path: c.thumbPath, cover_width: c.width, cover_height: c.height, cover_placeholder: c.placeholder ?? null })
        .eq('id', eventId),
      'Không lưu được ảnh bìa',
    );
    if (old.length) await db().storage.from(MEDIA_BUCKET).remove(old);
    return {};
  });
}

/** Drop the own cover (the cover falls back to the photos) and delete its files. */
export async function removeOwnCover(eventId: string) {
  return run(async () => {
    uuid.parse(eventId);
    const old = await ownCoverPaths(eventId);
    must(await db().from('clc_events').update(NO_OWN_COVER).eq('id', eventId), 'Không xóa được ảnh bìa');
    if (old.length) await db().storage.from(MEDIA_BUCKET).remove(old);
    return {};
  });
}

/** "Hiện trọn ảnh": show the own cover whole (logos, posters) instead of cropping it to fill. */
export async function setCoverFit(eventId: string, fit: 'cover' | 'contain') {
  return run(async () => {
    uuid.parse(eventId);
    must(await db().from('clc_events').update({ cover_fit: z.enum(['cover', 'contain']).parse(fit) }).eq('id', eventId), 'Không lưu được');
    return {};
  });
}

// ---- activities (the parts of an event: tournament, gala dinner…) ---------------
const activityInput = z.object({
  id: uuid.nullable(),
  kind: z.enum(ACTIVITY_KINDS),
  title: z.string().trim().min(1, 'Cần tên hoạt động').max(120),
  startsAt: z.string().min(1, 'Cần thời gian bắt đầu'),
  endsAt: z.string().optional(),
  locationName: optText(160),
  locationUrl: optText(500).refine((v) => v === null || /^https?:\/\//.test(v), 'Link địa điểm phải bắt đầu bằng http(s)://'),
  result: optText(300),
});
export type ActivityInput = z.input<typeof activityInput>;

/** Create or update an activity. Its app link (app_id / app_ref) is left alone: apps set it. */
export async function saveActivity(eventId: string, input: ActivityInput) {
  return run(async () => {
    uuid.parse(eventId);
    const v = activityInput.parse(input);
    const startsAt = fromLocalInput(v.startsAt);
    if (!startsAt) throw new Error('Thời gian bắt đầu không hợp lệ');
    const endsAt = v.endsAt ? fromLocalInput(v.endsAt) : null;
    if (endsAt && endsAt < startsAt) throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu');
    const row = {
      kind: v.kind,
      title: v.title,
      starts_at: startsAt,
      ends_at: endsAt,
      location_name: v.locationName,
      location_url: v.locationUrl,
      result: v.result,
      updated_at: new Date().toISOString(),
    };
    if (v.id) {
      must(await db().from('clc_event_activities').update(row).eq('id', v.id).eq('event_id', eventId), 'Không lưu được hoạt động');
      return { id: v.id };
    }
    const last = must(
      await db().from('clc_event_activities').select('sort').eq('event_id', eventId).order('sort', { ascending: false }).limit(1),
    ) as { sort: number }[];
    const saved = one(
      await db().from('clc_event_activities').insert({ ...row, event_id: eventId, sort: (last[0]?.sort ?? 0) + 1 }).select('id').single(),
      'Không tạo được hoạt động',
    );
    return { id: saved.id as string };
  });
}

export async function deleteActivity(eventId: string, activityId: string) {
  return run(async () => {
    uuid.parse(eventId);
    uuid.parse(activityId);
    must(await db().from('clc_event_activities').delete().eq('id', activityId).eq('event_id', eventId), 'Không xóa được hoạt động');
    return {};
  });
}

/** Move an activity one place earlier/later (dense re-numbering, like photos). */
export async function moveActivity(eventId: string, activityId: string, dir: -1 | 1) {
  return run(async () => {
    uuid.parse(eventId);
    uuid.parse(activityId);
    const rows = must(
      await db().from('clc_event_activities').select('id,sort,starts_at').eq('event_id', eventId).order('sort').order('starts_at'),
    ) as { id: string }[];
    const i = rows.findIndex((r) => r.id === activityId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return {};
    const order = rows.map((r) => r.id);
    [order[i], order[j]] = [order[j], order[i]];
    await Promise.all(order.map((id, k) => db().from('clc_event_activities').update({ sort: k + 1 }).eq('id', id)));
    return {};
  });
}

// ---- attendees & people --------------------------------------------------------
export async function setAttendees(eventId: string, list: { personId: string; note: string }[]) {
  return run(async () => {
    uuid.parse(eventId);
    const rows = z
      .array(z.object({ personId: uuid, note: optText(60) }))
      .max(200)
      .parse(list);
    must(await db().from('clc_event_people').delete().eq('event_id', eventId));
    if (rows.length) {
      must(
        await db()
          .from('clc_event_people')
          .insert(rows.map((r) => ({ event_id: eventId, person_id: r.personId, note: r.note }))),
        'Không lưu được người tham dự',
      );
    }
    return {};
  });
}

const personName = z.string().trim().min(1, 'Cần tên').max(60, 'Tên tối đa 60 ký tự');

export async function addPerson(name: string) {
  return run(async () => {
    const n = personName.parse(name);
    const p = one(await db().from('clc_people').insert({ name: n }).select('id,name').single(), `Thành viên "${n}"`);
    return { person: p as { id: string; name: string } };
  });
}

export async function renamePerson(id: string, name: string) {
  return run(async () => {
    uuid.parse(id);
    const n = personName.parse(name);
    must(await db().from('clc_people').update({ name: n }).eq('id', id), `Thành viên "${n}"`);
    return {};
  });
}

export async function deletePerson(id: string) {
  return run(async () => {
    uuid.parse(id);
    must(await db().from('clc_people').delete().eq('id', id));
    return {};
  });
}

// ---- settings ------------------------------------------------------------------
export async function setShowAttendance(show: boolean) {
  return run(async () => {
    z.boolean().parse(show);
    must(
      await db()
        .from('clc_settings')
        .upsert({ key: 'home', value: { showAttendance: show }, updated_at: new Date().toISOString() }),
    );
    return {};
  });
}

// ---- accounts & admins ---------------------------------------------------------
const email = z.string().trim().toLowerCase().email('Email không hợp lệ').max(200);

/** Escape LIKE wildcards so ilike() compares a whole name, case-insensitively. */
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Approve a claim: link the claimed member, or create (or reuse) the member for a new name. */
export async function approveAccount(userId: string) {
  return run(async () => {
    uuid.parse(userId);
    const acc = one(
      await db().from('clc_accounts').select('person_id,requested_name,status').eq('user_id', userId).maybeSingle(),
      'Không tìm thấy tài khoản',
    ) as { person_id: string | null; requested_name: string | null; status: string };
    let personId = acc.person_id;
    if (!personId && acc.requested_name) {
      const found = must(await db().from('clc_people').select('id').ilike('name', likeExact(acc.requested_name)).limit(1)) as { id: string }[];
      personId = found[0]?.id ?? (one(await db().from('clc_people').insert({ name: acc.requested_name }).select('id').single(), 'Không tạo được thành viên') as { id: string }).id;
    }
    if (!personId) throw new Error('Tài khoản chưa chọn thành viên');
    must(
      await db().from('clc_accounts').update({ status: 'approved', person_id: personId, requested_name: null, updated_at: new Date().toISOString() }).eq('user_id', userId),
      'Thành viên này đã thuộc tài khoản khác',
    );
    return {};
  });
}

export async function rejectAccount(userId: string) {
  return run(async () => {
    uuid.parse(userId);
    must(await db().from('clc_accounts').update({ status: 'rejected', updated_at: new Date().toISOString() }).eq('user_id', userId));
    return {};
  });
}

/** Detach the member: the user picks again (and needs approval again). */
export async function unlinkAccount(userId: string) {
  return run(async () => {
    uuid.parse(userId);
    must(
      await db().from('clc_accounts').update({ status: 'new', person_id: null, requested_name: null, updated_at: new Date().toISOString() }).eq('user_id', userId),
    );
    return {};
  });
}

export async function addAdmin(input: string) {
  return run(async () => {
    const e = email.parse(input);
    must(await db().from('clc_admins').upsert({ email: e }, { onConflict: 'email', ignoreDuplicates: true }));
    return {};
  });
}

export async function removeAdmin(input: string) {
  return run(async () => {
    const e = email.parse(input);
    if ((await getViewer())?.email === e) throw new Error('Không thể tự gỡ quyền của chính mình');
    must(await db().from('clc_admins').delete().eq('email', e));
    return {};
  });
}

// ---- enrollment & check-in -----------------------------------------------------
export async function setEnrollment(eventId: string, open: boolean, deadline: string) {
  return run(async () => {
    uuid.parse(eventId);
    z.boolean().parse(open);
    const d = deadline ? fromLocalInput(deadline) : null;
    if (deadline && !d) throw new Error('Hạn chót không hợp lệ');
    must(await db().from('clc_events').update({ enroll_open: open, enroll_deadline: d, updated_at: new Date().toISOString() }).eq('id', eventId));
    return {};
  });
}

export async function removeEnrollment(eventId: string, personId: string) {
  return run(async () => {
    uuid.parse(eventId);
    uuid.parse(personId);
    must(await db().from('clc_event_enrollments').delete().eq('event_id', eventId).eq('person_id', personId));
    return {};
  });
}

/** Live check-in screen: the current QR path (rotates every minute) and who has arrived. */
export async function checkinBoard(eventId: string) {
  try {
    await requireAdmin();
    uuid.parse(eventId);
    const r = await db()
      .from('clc_events')
      .select('slug,title,checkin_secret,enrolls:clc_event_enrollments(checked_in_at,person:clc_people(id,name))')
      .eq('id', eventId)
      .maybeSingle();
    const ev = one(r, 'Không tìm thấy sự kiện') as unknown as {
      slug: string;
      title: string;
      checkin_secret: string;
      enrolls: { checked_in_at: string | null; person: { id: string; name: string } | null }[];
    };
    const arrived = ev.enrolls
      .filter((e) => e.checked_in_at && e.person)
      .sort((a, b) => b.checked_in_at!.localeCompare(a.checked_in_at!))
      .map((e) => ({ id: e.person!.id, name: e.person!.name, at: e.checked_in_at! }));
    return {
      ok: true as const,
      title: ev.title,
      path: `/events/${ev.slug}/checkin?t=${makeToken(ev.checkin_secret, eventId)}`,
      arrived,
      enrolled: ev.enrolls.length,
    };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : 'Lỗi' };
  }
}
