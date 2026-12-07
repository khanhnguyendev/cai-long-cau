-- A tiny blurred preview of each photo (data: URL, ~16 px on the long edge, a few hundred bytes),
-- painted while the real thumbnail loads. Made in the browser at upload; older photos are
-- backfilled from the admin page.
alter table public.clc_event_photos add column if not exists placeholder text
  check (placeholder is null or (char_length(placeholder) <= 2000 and placeholder like 'data:image/%'));
