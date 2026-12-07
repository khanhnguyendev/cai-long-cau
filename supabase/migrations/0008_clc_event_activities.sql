-- Activities: the parts of an event (tournament, gala dinner, charity work…), each with its own
-- time, venue and result. Design: docs/event-activities.md.
-- An activity may link to an object of an app (app_id = the app's id such as 'badminton-tour',
-- app_ref = the id inside that app); the link replaces clc_events.app_id / app_ref, which stay
-- until no code reads them.

create table if not exists public.clc_event_activities (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.clc_events(id) on delete cascade,
  sort integer not null default 0,
  kind text not null default 'other' check (kind in ('badminton', 'gala', 'game', 'charity', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at >= starts_at),
  location_name text check (char_length(location_name) <= 160),
  location_url text check (location_url ~ '^https?://'),
  result text check (char_length(result) <= 300),
  app_id text check (app_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  app_ref text check (char_length(app_ref) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((app_id is null) = (app_ref is null))
);
create index if not exists clc_event_activities_event_idx on public.clc_event_activities (event_id, sort);
-- One app object belongs to at most one activity.
create unique index if not exists clc_event_activities_app_uq on public.clc_event_activities (app_id, app_ref) where app_id is not null;

alter table public.clc_event_activities enable row level security;
-- (no policies: only the service role reads/writes)

-- Carry over any app link stored on the event itself (none exist when this was written).
insert into public.clc_event_activities (event_id, kind, title, starts_at, ends_at, location_name, location_url, app_id, app_ref)
select e.id,
       case when e.app_id = 'badminton-tour' then 'badminton' when e.app_id = 'werewolf' then 'game' else 'other' end,
       e.title, e.starts_at, e.ends_at, e.location_name, e.location_url, e.app_id, e.app_ref
from public.clc_events e
where e.app_id is not null and e.app_ref is not null
  and not exists (select 1 from public.clc_event_activities a where a.app_id = e.app_id and a.app_ref = e.app_ref);
