import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { EVENT_SELECT, attendeesOf, readSettings, sortedPhotos, toPhoto, type EventRow } from './data';
import type { EventKind, HubSettings, PersonRef, PhotoView } from '../types';

/**
 * Hub admin = whoever knows CLC_ADMIN_PASSCODE (server env). Logging in sets an httpOnly cookie
 * "<expiry>.<hmac(passcode, expiry)>"; changing the passcode logs everyone out.
 */
const COOKIE = 'clc_admin';
const TTL_S = 60 * 60 * 24 * 30;

export function adminConfigured(): boolean {
  return Boolean(process.env.CLC_ADMIN_PASSCODE);
}

function sign(exp: number): string {
  return createHmac('sha256', process.env.CLC_ADMIN_PASSCODE!).update(`clc-admin:${exp}`).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPasscode(input: string): boolean {
  const real = process.env.CLC_ADMIN_PASSCODE;
  if (!real) return false;
  // Compare HMACs so the comparison is constant-time regardless of length.
  const h = (s: string) => createHmac('sha256', 'clc-passcode').update(s).digest('base64url');
  return safeEqual(h(input), h(real));
}

export async function setAdminCookie() {
  const exp = Math.floor(Date.now() / 1000) + TTL_S;
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL_S,
  });
}

export async function clearAdminCookie() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [expS, sig] = v.split('.');
  const exp = Number(expS);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now() || !sig) return false;
  return safeEqual(sig, sign(exp));
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error('Cần đăng nhập quản trị');
}

// ---- admin reads (uncached, admin pages only) ---------------------------------
export interface AdminEvent {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  locationUrl: string | null;
  summary: string | null;
  recap: string | null;
  coverPhotoId: string | null;
  showAttendees: boolean;
  published: boolean;
  photos: PhotoView[];
  attendees: PersonRef[];
}

export interface AdminPerson {
  id: string;
  name: string;
  eventCount: number;
}

function toAdminEvent(r: EventRow): AdminEvent {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    kind: r.kind,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    locationName: r.location_name,
    locationUrl: r.location_url,
    summary: r.summary,
    recap: r.recap,
    coverPhotoId: r.cover_photo_id,
    showAttendees: r.show_attendees,
    published: r.published,
    photos: sortedPhotos(r).map(toPhoto),
    attendees: attendeesOf(r),
  };
}

export async function adminOverview(): Promise<{ events: AdminEvent[]; people: AdminPerson[]; settings: HubSettings }> {
  await requireAdmin();
  const db = supabaseAdmin();
  const [ev, ppl, links, settings] = await Promise.all([
    db.from('clc_events').select(EVENT_SELECT).order('starts_at', { ascending: false }),
    db.from('clc_people').select('id,name').order('name'),
    db.from('clc_event_people').select('person_id'),
    readSettings(),
  ]);
  for (const r of [ev, ppl, links]) if (r.error) throw new Error(r.error.message);
  const counts = new Map<string, number>();
  for (const l of (links.data ?? []) as { person_id: string }[]) counts.set(l.person_id, (counts.get(l.person_id) ?? 0) + 1);
  return {
    events: ((ev.data ?? []) as unknown as EventRow[]).map(toAdminEvent),
    people: ((ppl.data ?? []) as { id: string; name: string }[])
      .map((p) => ({ ...p, eventCount: counts.get(p.id) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    settings,
  };
}

export async function adminEvent(id: string): Promise<AdminEvent | null> {
  await requireAdmin();
  const { data, error } = await supabaseAdmin().from('clc_events').select(EVENT_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAdminEvent(data as unknown as EventRow) : null;
}
