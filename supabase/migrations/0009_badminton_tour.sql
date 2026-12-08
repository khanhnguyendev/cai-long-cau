-- Giải cầu lông (badminton-tour): config-driven team tournaments. Design: docs/badminton-tour.md.
-- A tournament is a header row plus an append-only event log. The config itself is an event
-- (config_set), and standings, brackets and results are always recomputed from the log by the
-- pure engine in src/apps/badminton-tour/engine. Nothing derived is stored here.

create table if not exists public.badminton_tour_tournaments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  title text not null check (char_length(title) between 1 and 120),
  -- Mirror of the derived status, for listing without folding the log.
  status text not null default 'setup' check (status in ('setup', 'live', 'finished')),
  -- Sequence number of the last event; appends compare-and-swap on it.
  head_seq integer not null default 0,
  -- scrypt hash of the referee PIN ("scrypt$<salt hex>$<hash hex>"); null = no referee access.
  referee_pin_hash text,
  -- HMAC key for referee cookies; rotating it signs every referee out.
  -- Built from gen_random_uuid() (core Postgres): pgcrypto's gen_random_bytes is in the "extensions" schema on hosted Supabase.
  referee_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.badminton_tour_events (
  tournament_id uuid not null references public.badminton_tour_tournaments(id) on delete cascade,
  seq integer not null check (seq > 0),
  type text not null check (char_length(type) <= 40),
  payload jsonb not null,
  -- 'admin:<email>' or 'referee:<device id>'
  actor text not null check (char_length(actor) <= 200),
  created_at timestamptz not null default now(),
  primary key (tournament_id, seq)
);

alter table public.badminton_tour_tournaments enable row level security;
alter table public.badminton_tour_events enable row level security;
-- (no policies: only the service role reads/writes, through the app's route handlers)

-- Scores are append-only: events can never be edited or removed, except together with
-- their tournament (on delete cascade). Corrections are new events.
create or replace function public.badminton_tour_events_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from badminton_tour_tournaments t where t.id = old.tournament_id) then
    return old;
  end if;
  raise exception 'badminton_tour_events is append-only';
end;
$$;

drop trigger if exists badminton_tour_events_append_only on public.badminton_tour_events;
create trigger badminton_tour_events_append_only
  before update or delete on public.badminton_tour_events
  for each row execute function public.badminton_tour_events_append_only();

-- Append one event if the tournament is still at `expected` (optimistic concurrency).
-- Returns the new sequence number, or null when someone else appended first.
create or replace function public.badminton_tour_append(
  p_tournament uuid,
  p_expected integer,
  p_type text,
  p_payload jsonb,
  p_actor text,
  p_status text,
  p_title text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v integer;
begin
  update badminton_tour_tournaments
     set head_seq = head_seq + 1,
         status = coalesce(p_status, status),
         title = coalesce(p_title, title),
         updated_at = now()
   where id = p_tournament and head_seq = p_expected
  returning head_seq into v;
  if v is null then
    return null;
  end if;
  insert into badminton_tour_events (tournament_id, seq, type, payload, actor)
  values (p_tournament, v, p_type, p_payload, p_actor);
  return v;
end;
$$;

revoke all on function public.badminton_tour_append(uuid, integer, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.badminton_tour_append(uuid, integer, text, jsonb, text, text, text) to service_role;

-- Realtime: the server broadcasts {v} pings on "badminton-tour:t:<tournament id>". Everything a
-- tournament shows is public, so any signed-in device (the shared anonymous session included)
-- may listen. Pings carry no data; clients refetch the public view.
drop policy if exists "badminton-tour receive" on realtime.messages;
create policy "badminton-tour receive" on realtime.messages
  for select to authenticated
  using (realtime.topic() like 'badminton-tour:t:%');
