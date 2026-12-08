import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import type { LiveItem } from '@/platform/live';
import {
  DEFAULT_SETTINGS,
  type ActivityKind,
  type ActivityView,
  type CoverFit,
  type EventCard,
  type EventDetail,
  type EventKind,
  type HomeData,
  type HubSettings,
  type PersonHistory,
  type PersonRef,
  type PhotoView,
} from '../types';

/** Every public hub read is tagged with this; admin mutations call updateTag(HUB_TAG). */
export const HUB_TAG = 'clc-hub';
export const MEDIA_BUCKET = 'clc-media';

export function hubConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function mediaUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path}`;
}

// ---- row shapes ------------------------------------------------------------
export interface PhotoRow {
  id: string;
  path: string;
  thumb_path: string;
  placeholder: string | null;
  width: number;
  height: number;
  caption: string | null;
  sort: number;
}
export interface ActivityRow {
  id: string;
  sort: number;
  kind: ActivityKind;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location_name: string | null;
  location_url: string | null;
  result: string | null;
  app_id: string | null;
  app_ref: string | null;
}
export interface EventRow {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string | null;
  location_name: string | null;
  location_url: string | null;
  summary: string | null;
  recap: string | null;
  cover_photo_id: string | null;
  /** The event's own cover (not a photo of the gallery); all four set or all null. */
  cover_path: string | null;
  cover_thumb_path: string | null;
  cover_width: number | null;
  cover_height: number | null;
  cover_placeholder: string | null;
  cover_fit: CoverFit;
  show_attendees: boolean;
  published: boolean;
  app_id: string | null;
  app_ref: string | null;
  photos: PhotoRow[];
  activities: ActivityRow[];
  people: { note: string | null; person: { id: string; name: string } | null }[];
  enroll_open: boolean;
  enroll_deadline: string | null;
  enrolls: { created_at: string; checked_in_at: string | null; person: { id: string; name: string } | null }[];
}

/** PostgREST select with embeds. Photos use the FK hint because clc_events also references photos (cover). */
export const EVENT_SELECT =
  'id,slug,title,kind,starts_at,ends_at,location_name,location_url,summary,recap,cover_photo_id,cover_path,cover_thumb_path,cover_width,cover_height,cover_placeholder,cover_fit,show_attendees,published,app_id,app_ref,enroll_open,enroll_deadline,' +
  'photos:clc_event_photos!clc_event_photos_event_id_fkey(id,path,thumb_path,placeholder,width,height,caption,sort),' +
  'activities:clc_event_activities(id,sort,kind,title,starts_at,ends_at,location_name,location_url,result,app_id,app_ref),' +
  'people:clc_event_people(note,person:clc_people(id,name)),' +
  'enrolls:clc_event_enrollments(created_at,checked_in_at,person:clc_people(id,name))';

export function toPhoto(p: PhotoRow): PhotoView {
  return { id: p.id, url: mediaUrl(p.path), thumbUrl: mediaUrl(p.thumb_path), placeholder: p.placeholder ?? null, width: p.width, height: p.height, caption: p.caption };
}

/** The event's own cover as a PhotoView, or null when it has none. */
export function ownCover(r: EventRow): PhotoView | null {
  if (!r.cover_path || !r.cover_thumb_path || !r.cover_width || !r.cover_height) return null;
  return {
    id: `cover-${r.id}`,
    url: mediaUrl(r.cover_path),
    thumbUrl: mediaUrl(r.cover_thumb_path),
    placeholder: r.cover_placeholder ?? null,
    width: r.cover_width,
    height: r.cover_height,
    caption: null,
  };
}

/** Cover shown on the card and the event page: its own cover, else the chosen photo, else the first photo. */
export function coverOf(r: EventRow, photos: PhotoRow[] = sortedPhotos(r)): PhotoView | null {
  const own = ownCover(r);
  if (own) return own;
  const p = photos.find((x) => x.id === r.cover_photo_id) ?? photos[0];
  return p ? toPhoto(p) : null;
}

/** Only an own cover can be shown whole; a cover picked from the photos always fills its frame. */
export function coverFitOf(r: EventRow): CoverFit {
  return ownCover(r) && r.cover_fit === 'contain' ? 'contain' : 'cover';
}

/** Activities in their set order, then by start time. */
export function activitiesOf(r: EventRow): ActivityView[] {
  return [...(r.activities ?? [])]
    .sort((a, b) => a.sort - b.sort || a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id))
    .map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      locationName: a.location_name,
      locationUrl: a.location_url,
      result: a.result,
      appId: a.app_id,
      appRef: a.app_ref,
    }));
}

export function sortedPhotos(r: EventRow): PhotoRow[] {
  return [...(r.photos ?? [])].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
}

export function attendeesOf(r: EventRow): PersonRef[] {
  return (r.people ?? [])
    .filter((x) => x.person)
    .map((x) => ({ id: x.person!.id, name: x.person!.name, note: x.note }))
    .sort((a, b) => Number(!!b.note) - Number(!!a.note) || a.name.localeCompare(b.name, 'vi'));
}

export function enrollmentsOf(r: EventRow) {
  return (r.enrolls ?? [])
    .filter((x) => x.person)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((x) => ({ id: x.person!.id, name: x.person!.name, createdAt: x.created_at, checkedInAt: x.checked_in_at }));
}

function toCard(r: EventRow, settings: HubSettings): EventCard {
  const photos = sortedPhotos(r);
  const visible = settings.showAttendance && r.show_attendees;
  const enrolls = enrollmentsOf(r);
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    kind: r.kind,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    locationName: r.location_name,
    summary: r.summary,
    cover: coverOf(r, photos),
    coverFit: coverFitOf(r),
    photoCount: photos.length,
    attendees: visible ? attendeesOf(r) : null,
    enrollOpen: r.enroll_open,
    enrollDeadline: r.enroll_deadline,
    enrollCount: enrolls.length,
    enrolled: visible ? enrolls.map((e) => ({ id: e.id, name: e.name, checkedIn: !!e.checkedInAt })) : null,
  };
}

export async function readSettings(): Promise<HubSettings> {
  const { data, error } = await supabaseAdmin().from('clc_settings').select('value').eq('key', 'home').maybeSingle();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_SETTINGS, ...((data?.value as Partial<HubSettings> | undefined) ?? {}) };
}

// ---- live (not cached: read per request) ------------------------------------
/** An event without an end time counts as running for this long after it starts. */
const OPEN_ENDED_MS = 4 * 60 * 60 * 1000;

/** Published events running right now, for the "Đang diễn ra" block. */
export async function getLiveEvents(now = Date.now()): Promise<LiveItem[]> {
  if (!hubConfigured()) return [];
  const iso = new Date(now).toISOString();
  const openSince = new Date(now - OPEN_ENDED_MS).toISOString();
  const { data, error } = await supabaseAdmin()
    .from('clc_events')
    .select('slug, title, starts_at, location_name')
    .eq('published', true)
    .lte('starts_at', iso)
    .or(`ends_at.gte.${iso},and(ends_at.is.null,starts_at.gte.${openSince})`)
    .order('starts_at', { ascending: false })
    .limit(4);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { slug: string; title: string; starts_at: string; location_name: string | null }[]).map((e) => ({
    key: `event:${e.slug}`,
    kind: 'event' as const,
    title: e.title,
    detail: e.location_name ? `Sự kiện · ${e.location_name}` : 'Sự kiện',
    href: `/events/${e.slug}`,
    cta: 'Xem',
    at: e.starts_at,
  }));
}

// ---- public, cached reads ---------------------------------------------------
export async function getHomeData(): Promise<HomeData> {
  'use cache';
  cacheTag(HUB_TAG);
  cacheLife('days');
  if (!hubConfigured()) return { configured: false, events: [], people: null };

  const [settings, res] = await Promise.all([
    readSettings(),
    supabaseAdmin().from('clc_events').select(EVENT_SELECT).eq('published', true).order('starts_at', { ascending: false }),
  ]);
  if (res.error) throw new Error(res.error.message);
  const rows = (res.data ?? []) as unknown as EventRow[];
  const events = rows.map((r) => toCard(r, settings));

  let people: PersonHistory[] | null = null;
  if (settings.showAttendance) {
    const byId = new Map<string, PersonHistory>();
    // Only events whose attendees are visible count, so a hidden list never leaks via a person's history.
    for (const ev of events) {
      for (const a of ev.attendees ?? []) {
        const p = byId.get(a.id) ?? { id: a.id, name: a.name, events: [] };
        p.events.push({ slug: ev.slug, title: ev.title, startsAt: ev.startsAt, note: a.note });
        byId.set(a.id, p);
      }
    }
    people = [...byId.values()].sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name, 'vi'));
  }
  return { configured: true, events, people };
}

export async function getEvent(slug: string): Promise<EventDetail | null> {
  'use cache';
  cacheTag(HUB_TAG);
  cacheLife('days');
  if (!hubConfigured()) return null;

  const [settings, res] = await Promise.all([
    readSettings(),
    supabaseAdmin().from('clc_events').select(EVENT_SELECT).eq('slug', slug).eq('published', true).maybeSingle(),
  ]);
  if (res.error) throw new Error(res.error.message);
  if (!res.data) return null;
  const r = res.data as unknown as EventRow;
  return {
    ...toCard(r, settings),
    locationUrl: r.location_url,
    recap: r.recap,
    photos: sortedPhotos(r).map(toPhoto),
    activities: activitiesOf(r),
    appId: r.app_id,
    appRef: r.app_ref,
  };
}
