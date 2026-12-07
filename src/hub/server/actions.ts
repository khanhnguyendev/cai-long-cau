'use server';
import { randomUUID } from 'node:crypto';
import { updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { EVENT_KINDS } from '../types';
import { fromLocalInput, slugify } from '../format';
import { checkPasscode, clearAdminCookie, requireAdmin, setAdminCookie } from './admin';
import { HUB_TAG, MEDIA_BUCKET } from './data';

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

// ---- session -------------------------------------------------------------------
export async function login(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const code = String(form.get('passcode') ?? '');
  if (!checkPasscode(code)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: 'Sai mã quản trị' };
  }
  await setAdminCookie();
  redirect('/admin');
}

export async function logout() {
  await clearAdminCookie();
  redirect('/');
}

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
        .insert(list.map((p) => ({ id: p.id, event_id: eventId, path: p.path, thumb_path: p.thumbPath, width: p.width, height: p.height, sort: sort++ }))),
      'Không lưu được ảnh',
    );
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
