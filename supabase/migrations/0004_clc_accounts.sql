-- CLC hub: Google sign-in accounts, admins by email, event enrollment and QR check-in.
-- Same model as 0003: RLS on, no policies; the Next.js server reads/writes with the service role.

-- Who may use /admin. Managed from /admin; add the first one here or in the Supabase Table editor:
--   insert into public.clc_admins (email) values ('you@gmail.com');
create table if not exists public.clc_admins (
  email text primary key check (email = lower(email) and email like '%@%'),
  created_at timestamptz not null default now()
);

-- One row per Google user. A user claims a member (clc_people) or asks for a new name; an admin approves.
create table if not exists public.clc_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  person_id uuid references public.clc_people(id) on delete set null,     -- claimed member
  requested_name text check (char_length(requested_name) between 1 and 60), -- or a new member's name
  status text not null default 'new' check (status in ('new', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- A member belongs to at most one approved account.
create unique index if not exists clc_accounts_person_uq on public.clc_accounts (person_id) where status = 'approved';
create index if not exists clc_accounts_status_idx on public.clc_accounts (status);

alter table public.clc_events add column if not exists enroll_open boolean not null default false;
alter table public.clc_events add column if not exists enroll_deadline timestamptz;
-- Signs the rotating QR check-in codes of this event. Built from gen_random_uuid() (core Postgres),
-- because pgcrypto's gen_random_bytes lives in the "extensions" schema on hosted Supabase.
alter table public.clc_events add column if not exists checkin_secret text not null
  default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

create table if not exists public.clc_event_enrollments (
  event_id uuid not null references public.clc_events(id) on delete cascade,
  person_id uuid not null references public.clc_people(id) on delete cascade,
  created_at timestamptz not null default now(),
  checked_in_at timestamptz,
  primary key (event_id, person_id)
);
create index if not exists clc_event_enrollments_person_idx on public.clc_event_enrollments (person_id);

alter table public.clc_admins enable row level security;
alter table public.clc_accounts enable row level security;
alter table public.clc_event_enrollments enable row level security;
