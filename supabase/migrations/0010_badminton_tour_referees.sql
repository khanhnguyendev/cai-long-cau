-- Giải cầu lông: one referee per match, replacing the shared tournament PIN.
-- An admin gives a match to a referee in one of two ways, and the newer one always replaces the
-- older (a match never has two referees):
--   email — that Google account scores the match once signed in;
--   qr    — a single-use link (shown as a QR code). Whoever scans it first types a name and
--           their device gets the match; the token is then cleared so the code cannot be reused.
-- A new QR or a new email for the same match revokes the previous referee at once.

create table if not exists public.badminton_tour_referees (
  tournament_id uuid not null references public.badminton_tour_tournaments(id) on delete cascade,
  -- Stable engine match id, e.g. "rr:r1:t1-t2:AB".
  match_id text not null check (char_length(match_id) <= 120),
  -- Assigned Google account (lowercase), for an email referee.
  email text check (email is null or char_length(email) <= 254),
  -- Unclaimed QR token; null once scanned.
  qr_token text check (qr_token is null or char_length(qr_token) <= 64),
  -- Device id (from the signed referee cookie) that scanned the QR, and the name it gave.
  device text check (device is null or char_length(device) <= 32),
  name text check (name is null or char_length(name) <= 60),
  assigned_by text,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, match_id),
  -- Either an email referee, or a QR (waiting for a scan, or claimed by a device).
  check ((email is not null and qr_token is null and device is null) or (email is null and (qr_token is not null or device is not null)))
);

create index if not exists badminton_tour_referees_device on public.badminton_tour_referees (tournament_id, device) where device is not null;
create index if not exists badminton_tour_referees_email on public.badminton_tour_referees (tournament_id, email) where email is not null;

alter table public.badminton_tour_referees enable row level security;
-- (no policies: only the service role reads/writes, through the app's route handlers)

-- The PIN is no longer read. The column stays until a later migration so the app version still
-- deployed while this one is applied keeps working.
comment on column public.badminton_tour_tournaments.referee_pin_hash is 'Unused since 0010 (per-match referees); drop later.';
