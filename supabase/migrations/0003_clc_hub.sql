-- CLC hub: the group's event / tournament history shown on the home page.
-- Platform-level tables use the clc_ prefix. All access goes through the Next.js server
-- (service role): public reads are cached server-side, writes need the admin passcode.

create table if not exists public.clc_people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);
create unique index if not exists clc_people_name_uq on public.clc_people (lower(name));

create table if not exists public.clc_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'event' check (kind in ('event', 'tournament', 'game_night', 'trip')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location_name text check (char_length(location_name) <= 160),
  location_url text check (location_url ~ '^https?://'),
  summary text check (char_length(summary) <= 300),        -- one line on the home card
  recap text check (char_length(recap) <= 20000),          -- full write-up on the event page
  cover_photo_id uuid,
  show_attendees boolean not null default true,            -- per-event attendee visibility
  published boolean not null default true,
  app_id text,                                             -- e.g. 'badminton-tour' when created by an app
  app_ref text,                                            -- id inside that app (tournament id …)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clc_events_starts_idx on public.clc_events (starts_at desc);

create table if not exists public.clc_event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.clc_events(id) on delete cascade,
  path text not null,              -- storage object in bucket clc-media (full size, ≤ 2048 px)
  thumb_path text not null,        -- ≤ 640 px
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  caption text check (char_length(caption) <= 200),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists clc_event_photos_event_idx on public.clc_event_photos (event_id, sort);

alter table public.clc_events drop constraint if exists clc_events_cover_fk;
alter table public.clc_events add constraint clc_events_cover_fk
  foreign key (cover_photo_id) references public.clc_event_photos(id) on delete set null;

create table if not exists public.clc_event_people (
  event_id uuid not null references public.clc_events(id) on delete cascade,
  person_id uuid not null references public.clc_people(id) on delete cascade,
  note text check (char_length(note) <= 60),                -- e.g. 'Vô địch', 'MVP', 'Quản trò'
  primary key (event_id, person_id)
);
create index if not exists clc_event_people_person_idx on public.clc_event_people (person_id);

create table if not exists public.clc_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.clc_settings (key, value)
values ('home', '{"showAttendance": true}')
on conflict (key) do nothing;

alter table public.clc_people enable row level security;
alter table public.clc_events enable row level security;
alter table public.clc_event_photos enable row level security;
alter table public.clc_event_people enable row level security;
alter table public.clc_settings enable row level security;
-- (no policies: only the service role reads/writes)

-- Photos: public bucket (anyone with the URL can view; the event pages are public anyway).
-- Uploads use short-lived signed upload URLs issued by the server to the admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clc-media', 'clc-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
