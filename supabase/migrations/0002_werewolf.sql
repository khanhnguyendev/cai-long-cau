-- CLC · Ma Sói (app id: werewolf)
-- All game data is accessed ONLY through route handlers using the service-role key.
-- RLS is enabled on every table with NO policies for anon/authenticated → direct reads are denied.
-- Realtime private channels are authorised by an RLS policy on realtime.messages.

create table if not exists public.werewolf_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  gm_uid uuid not null,
  is_demo boolean not null default false,
  state jsonb not null,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
create index if not exists werewolf_rooms_last_activity_idx on public.werewolf_rooms (last_activity_at);

create table if not exists public.werewolf_members (
  id bigserial primary key,
  room_id uuid not null references public.werewolf_rooms(id) on delete cascade,
  uid uuid,                       -- null for demo bot seats / seats awaiting a rejoin code
  kind text not null check (kind in ('gm', 'screen', 'player')),
  seat_id integer,
  rejoin_code_hash text,
  rejoin_expires_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists werewolf_members_room_seat_uq on public.werewolf_members (room_id, seat_id) where seat_id is not null;
create unique index if not exists werewolf_members_room_uid_player_uq on public.werewolf_members (room_id, uid) where kind = 'player' and uid is not null;
create index if not exists werewolf_members_uid_idx on public.werewolf_members (uid);

create table if not exists public.werewolf_notes (
  room_id uuid not null references public.werewolf_rooms(id) on delete cascade,
  uid uuid not null,
  seat_key text not null,          -- 'gm' or seat id (so a rebound seat keeps its notes)
  body text not null default '',
  updated_at timestamptz not null default now(),
  primary key (room_id, seat_key)
);

create table if not exists public.werewolf_dead_chat (
  id bigserial primary key,
  room_id uuid not null references public.werewolf_rooms(id) on delete cascade,
  seat_id integer not null,
  name text not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists werewolf_dead_chat_room_idx on public.werewolf_dead_chat (room_id, id);

alter table public.werewolf_rooms enable row level security;
alter table public.werewolf_members enable row level security;
alter table public.werewolf_notes enable row level security;
alter table public.werewolf_dead_chat enable row level security;
-- (intentionally no policies: only the service role can read/write)

-- Realtime authorisation -------------------------------------------------
-- Topics (see src/apps/werewolf/topics.ts):
--   werewolf:room:<room_id>            any member of the room (public pings + presence)
--   werewolf:gm:<room_id>              the GM device
--   werewolf:seat:<room_id>:<seat_id>  the device bound to that seat (or the GM of a demo room)
create or replace function public.werewolf_can_join_topic(topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  parts text[] := string_to_array(topic, ':');
  rid uuid;
  me uuid := auth.uid();
begin
  if me is null or array_length(parts, 1) < 3 or parts[1] <> 'werewolf' then
    return false;
  end if;
  begin
    rid := parts[3]::uuid;
  exception when others then
    return false;
  end;
  if parts[2] = 'room' then
    return exists (select 1 from werewolf_members m where m.room_id = rid and m.uid = me);
  elsif parts[2] = 'gm' then
    return exists (select 1 from werewolf_members m where m.room_id = rid and m.uid = me and m.kind = 'gm');
  elsif parts[2] = 'seat' and array_length(parts, 1) = 4 then
    return exists (
      select 1 from werewolf_members m
      where m.room_id = rid and m.uid = me and m.kind = 'player' and m.seat_id::text = parts[4]
    ) or exists (
      select 1 from werewolf_members m join werewolf_rooms r on r.id = m.room_id
      where m.room_id = rid and m.uid = me and m.kind = 'gm' and r.is_demo
    );
  end if;
  return false;
end;
$$;

revoke all on function public.werewolf_can_join_topic(text) from public;
grant execute on function public.werewolf_can_join_topic(text) to authenticated;

drop policy if exists "werewolf receive" on realtime.messages;
create policy "werewolf receive" on realtime.messages
  for select to authenticated
  using (realtime.topic() like 'werewolf:%' and public.werewolf_can_join_topic(realtime.topic()));

drop policy if exists "werewolf presence" on realtime.messages;
create policy "werewolf presence" on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'presence'
    and realtime.topic() like 'werewolf:%'
    and public.werewolf_can_join_topic(realtime.topic())
  );

-- Expiry (called by the shared cron route) ---------------------------------
create or replace function public.werewolf_expire(max_idle interval default interval '12 hours')
returns integer
language sql
security definer
set search_path = public
as $$
  with d as (delete from werewolf_rooms where last_activity_at < now() - max_idle returning 1)
  select count(*)::int from d;
$$;
revoke all on function public.werewolf_expire(interval) from public;
