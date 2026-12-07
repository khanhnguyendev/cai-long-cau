'use server';
import { refresh, updateTag } from 'next/cache';
import { z } from 'zod';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { getViewer, memberOf } from './account';
import { verifyToken } from './checkinToken';
import { HUB_TAG } from './data';

/** Actions a signed-in member takes for themself: claim a name, sign up, check in. */
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const db = () => supabaseAdmin();
const uuid = z.string().uuid();

async function attempt<T extends object>(fn: () => Promise<T>, publicChange: boolean): Promise<Result<T>> {
  try {
    const out = await fn();
    if (publicChange) updateTag(HUB_TAG);
    else refresh();
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => i.message).join('; ') };
    return { ok: false, error: e instanceof Error ? e.message : 'Lỗi không xác định' };
  }
}

function check(r: { error: { message: string; code?: string } | null }, what = 'Lỗi cơ sở dữ liệu') {
  if (r.error) throw new Error(r.error.code === '23505' ? `${what}: đã có người khác dùng` : `${what}: ${r.error.message}`);
}

async function requireMember() {
  const m = memberOf(await getViewer());
  if ('error' in m) throw new Error(m.error);
  return m.personId;
}

// ---- claim a member ------------------------------------------------------------
const claimInput = z.union([
  z.object({ personId: uuid }),
  z.object({ newName: z.string().trim().min(1, 'Cần tên').max(60, 'Tên tối đa 60 ký tự') }),
]);

/** "This is me": claim a listed member or ask for a new one. Admins are approved at once. */
export async function claimMember(input: z.input<typeof claimInput>) {
  return attempt(async () => {
    const v = await getViewer();
    if (!v) throw new Error('Cần đăng nhập Google');
    if (v.status === 'approved') throw new Error('Tài khoản đã gắn với thành viên. Nhờ admin gỡ nếu cần đổi.');
    const c = claimInput.parse(input);
    const now = new Date().toISOString();
    let personId: string | null = null;
    let requested: string | null = null;

    if ('personId' in c) {
      const p = await db().from('clc_people').select('id').eq('id', c.personId).maybeSingle();
      check(p);
      if (!p.data) throw new Error('Không tìm thấy thành viên');
      const taken = await db().from('clc_accounts').select('user_id').eq('person_id', c.personId).eq('status', 'approved').neq('user_id', v.id).limit(1);
      check(taken);
      if (taken.data?.length) throw new Error('Thành viên này đã có tài khoản. Nếu đó là bạn, hãy báo admin.');
      personId = c.personId;
    } else {
      const same = await db().from('clc_people').select('id').ilike('name', c.newName.replace(/[\\%_]/g, (x) => `\\${x}`)).limit(1);
      check(same);
      if (same.data?.length) throw new Error(`"${c.newName}" đã có trong danh sách, hãy chọn tên đó.`);
      if (v.isAdmin) {
        const ins = await db().from('clc_people').insert({ name: c.newName }).select('id').single();
        check(ins, 'Không tạo được thành viên');
        personId = (ins.data as { id: string }).id;
      } else requested = c.newName;
    }

    const status = v.isAdmin ? 'approved' : 'pending';
    const up = await db()
      .from('clc_accounts')
      .upsert(
        { user_id: v.id, email: v.email, display_name: v.name, avatar_url: v.avatarUrl, person_id: personId, requested_name: requested, status, updated_at: now },
        { onConflict: 'user_id' },
      );
    check(up, 'Không lưu được');
    return { status };
  }, false);
}

/** Withdraw a pending (or rejected) claim to pick again. */
export async function withdrawClaim() {
  return attempt(async () => {
    const v = await getViewer();
    if (!v) throw new Error('Cần đăng nhập Google');
    if (v.status === 'approved') throw new Error('Tài khoản đã được duyệt');
    check(await db().from('clc_accounts').update({ status: 'new', person_id: null, requested_name: null, updated_at: new Date().toISOString() }).eq('user_id', v.id));
    return {};
  }, false);
}

// ---- enrollment ----------------------------------------------------------------
export async function enroll(eventId: string) {
  return attempt(async () => {
    uuid.parse(eventId);
    const personId = await requireMember();
    const ev = await db().from('clc_events').select('published,enroll_open,enroll_deadline').eq('id', eventId).maybeSingle();
    check(ev);
    const e = ev.data as { published: boolean; enroll_open: boolean; enroll_deadline: string | null } | null;
    if (!e?.published) throw new Error('Không tìm thấy sự kiện');
    if (!e.enroll_open) throw new Error('Sự kiện chưa mở đăng ký');
    if (e.enroll_deadline && Date.parse(e.enroll_deadline) < Date.now()) throw new Error('Đã hết hạn đăng ký');
    check(await db().from('clc_event_enrollments').upsert({ event_id: eventId, person_id: personId }, { onConflict: 'event_id,person_id', ignoreDuplicates: true }));
    return {};
  }, true);
}

export async function unenroll(eventId: string) {
  return attempt(async () => {
    uuid.parse(eventId);
    const personId = await requireMember();
    const r = await db().from('clc_event_enrollments').select('checked_in_at').eq('event_id', eventId).eq('person_id', personId).maybeSingle();
    check(r);
    if ((r.data as { checked_in_at: string | null } | null)?.checked_in_at) throw new Error('Bạn đã check-in, không hủy được nữa');
    check(await db().from('clc_event_enrollments').delete().eq('event_id', eventId).eq('person_id', personId));
    return {};
  }, true);
}

// ---- check-in ------------------------------------------------------------------
/** Scanned the event's QR: mark present (signing up if needed) and add to the attendee list. */
export async function checkIn(eventId: string, token: string) {
  return attempt(async () => {
    uuid.parse(eventId);
    z.string().max(64).parse(token);
    const ev = await db().from('clc_events').select('published,checkin_secret').eq('id', eventId).maybeSingle();
    check(ev);
    const e = ev.data as { published: boolean; checkin_secret: string } | null;
    if (!e?.published) throw new Error('Không tìm thấy sự kiện');
    if (!verifyToken(e.checkin_secret, eventId, token)) throw new Error('Mã QR đã hết hạn, hãy quét lại mã đang hiện');
    const personId = await requireMember();
    const now = new Date().toISOString();
    check(await db().from('clc_event_enrollments').upsert({ event_id: eventId, person_id: personId }, { onConflict: 'event_id,person_id', ignoreDuplicates: true }));
    check(await db().from('clc_event_enrollments').update({ checked_in_at: now }).eq('event_id', eventId).eq('person_id', personId).is('checked_in_at', null));
    check(await db().from('clc_event_people').upsert({ event_id: eventId, person_id: personId }, { onConflict: 'event_id,person_id', ignoreDuplicates: true }));
    return {};
  }, true);
}
