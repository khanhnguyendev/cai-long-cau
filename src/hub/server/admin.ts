import 'server-only';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { EVENT_SELECT, activitiesOf, attendeesOf, coverFitOf, enrollmentsOf, ownCover, readSettings, sortedPhotos, toPhoto, type EventRow } from './data';
import { getViewer, type AccountStatus } from './account';
import type { ActivityView, CoverFit, EventKind, HubSettings, PersonRef, PhotoView } from '../types';

/** Hub admin = a signed-in Google user whose email is in clc_admins (managed in /admin). */
export async function isAdmin(): Promise<boolean> {
  return (await getViewer())?.isAdmin ?? false;
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error('Cần đăng nhập bằng tài khoản quản trị');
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
  /** The event's own cover (Ảnh bìa riêng), not part of the photos. */
  ownCover: PhotoView | null;
  coverFit: CoverFit;
  showAttendees: boolean;
  published: boolean;
  photos: PhotoView[];
  activities: ActivityView[];
  attendees: PersonRef[];
  enrollOpen: boolean;
  enrollDeadline: string | null;
  enrollments: { id: string; name: string; createdAt: string; checkedInAt: string | null }[];
}

export interface AdminAccount {
  userId: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  status: AccountStatus;
  person: { id: string; name: string } | null;
  requestedName: string | null;
  updatedAt: string;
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
    ownCover: ownCover(r),
    coverFit: coverFitOf(r),
    showAttendees: r.show_attendees,
    published: r.published,
    photos: sortedPhotos(r).map(toPhoto),
    activities: activitiesOf(r),
    attendees: attendeesOf(r),
    enrollOpen: r.enroll_open,
    enrollDeadline: r.enroll_deadline,
    enrollments: enrollmentsOf(r),
  };
}

export interface AdminOverview {
  events: AdminEvent[];
  people: AdminPerson[];
  settings: HubSettings;
  accounts: AdminAccount[];
  admins: string[];
  me: string;
}

export async function adminOverview(): Promise<AdminOverview> {
  await requireAdmin();
  const me = (await getViewer())!.email;
  const db = supabaseAdmin();
  const [ev, ppl, links, settings, acc, adm] = await Promise.all([
    db.from('clc_events').select(EVENT_SELECT).order('starts_at', { ascending: false }),
    db.from('clc_people').select('id,name').order('name'),
    db.from('clc_event_people').select('person_id'),
    readSettings(),
    db.from('clc_accounts').select('user_id,email,display_name,avatar_url,status,requested_name,updated_at,person:clc_people(id,name)').order('updated_at', { ascending: false }),
    db.from('clc_admins').select('email').order('created_at'),
  ]);
  for (const r of [ev, ppl, links, acc, adm]) if (r.error) throw new Error(r.error.message);
  const counts = new Map<string, number>();
  for (const l of (links.data ?? []) as { person_id: string }[]) counts.set(l.person_id, (counts.get(l.person_id) ?? 0) + 1);
  return {
    events: ((ev.data ?? []) as unknown as EventRow[]).map(toAdminEvent),
    people: ((ppl.data ?? []) as { id: string; name: string }[])
      .map((p) => ({ ...p, eventCount: counts.get(p.id) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    settings,
    accounts: ((acc.data ?? []) as unknown as {
      user_id: string; email: string; display_name: string | null; avatar_url: string | null; status: AccountStatus;
      requested_name: string | null; updated_at: string; person: { id: string; name: string } | null;
    }[]).map((a) => ({
      userId: a.user_id, email: a.email, displayName: a.display_name, avatarUrl: a.avatar_url, status: a.status,
      person: a.person, requestedName: a.requested_name, updatedAt: a.updated_at,
    })),
    admins: ((adm.data ?? []) as { email: string }[]).map((a) => a.email),
    me,
  };
}

export async function adminEvent(id: string): Promise<AdminEvent | null> {
  await requireAdmin();
  const { data, error } = await supabaseAdmin().from('clc_events').select(EVENT_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAdminEvent(data as unknown as EventRow) : null;
}
