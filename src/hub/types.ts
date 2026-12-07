/** CLC hub (home page history): types shared by server and client. */

export const EVENT_KINDS = ['event', 'tournament', 'game_night', 'trip'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const KIND_LABEL: Record<EventKind, string> = {
  event: 'Sự kiện',
  tournament: 'Giải đấu',
  game_night: 'Đêm game',
  trip: 'Đi chơi',
};

/** How a cover fills its frame: crop to fill, or show the whole image (logos, posters). */
export type CoverFit = 'cover' | 'contain';

export const ACTIVITY_KINDS = ['badminton', 'gala', 'game', 'charity', 'other'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_KIND_LABEL: Record<ActivityKind, string> = {
  badminton: 'Cầu lông',
  gala: 'Gala / tiệc',
  game: 'Trò chơi',
  charity: 'Thiện nguyện',
  other: 'Khác',
};

/** One part of an event (tournament, gala dinner…). Design: docs/event-activities.md. */
export interface ActivityView {
  id: string;
  kind: ActivityKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  locationUrl: string | null;
  result: string | null;
  /** Link to an object of an app ('badminton-tour' + tournament id…); both null when unlinked. */
  appId: string | null;
  appRef: string | null;
}

export interface PhotoView {
  id: string;
  url: string;
  thumbUrl: string;
  /** Tiny blurred preview (data: URL) shown until the picture loads; null for photos not backfilled yet. */
  placeholder: string | null;
  width: number;
  height: number;
  caption: string | null;
}

export interface PersonRef {
  id: string;
  name: string;
  note: string | null;
}

export interface EventCard {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  summary: string | null;
  cover: PhotoView | null;
  /** 'contain' only for an own cover marked "Hiện trọn ảnh". */
  coverFit: CoverFit;
  photoCount: number;
  /** null when attendees are hidden (global setting off or hidden on this event). */
  attendees: PersonRef[] | null;
  /** Sign-ups are open (until enrollDeadline, if set). */
  enrollOpen: boolean;
  enrollDeadline: string | null;
  enrollCount: number;
  /** Who signed up, oldest first; null when attendees are hidden. */
  enrolled: EnrollRef[] | null;
}

export interface EnrollRef {
  id: string;
  name: string;
  checkedIn: boolean;
}

export interface EventDetail extends EventCard {
  locationUrl: string | null;
  recap: string | null;
  photos: PhotoView[];
  activities: ActivityView[];
  appId: string | null;
  appRef: string | null;
}

export interface PersonHistory {
  id: string;
  name: string;
  events: { slug: string; title: string; startsAt: string; note: string | null }[];
}

export interface HomeData {
  /** false when Supabase env vars are missing (local dev without a project). */
  configured: boolean;
  events: EventCard[];
  /** null when the "show attendance history" setting is off. */
  people: PersonHistory[] | null;
}

export interface HubSettings {
  showAttendance: boolean;
}

export const DEFAULT_SETTINGS: HubSettings = { showAttendance: true };
