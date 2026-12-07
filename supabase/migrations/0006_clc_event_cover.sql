-- A cover image of the event's own (a poster, a logo) that is not one of its photos: it is shown on
-- the home card and at the top of the event page, never in the gallery. When it is empty the cover is
-- still picked from the photos (cover_photo_id, else the first photo).
-- Files live in the clc-media bucket under events/<event id>/cover-<uuid>.<ext> and …_t.<ext>.
alter table public.clc_events add column if not exists cover_path text;
alter table public.clc_events add column if not exists cover_thumb_path text;
alter table public.clc_events add column if not exists cover_width integer check (cover_width > 0);
alter table public.clc_events add column if not exists cover_height integer check (cover_height > 0);
alter table public.clc_events add column if not exists cover_placeholder text
  check (cover_placeholder is null or (char_length(cover_placeholder) <= 2000 and cover_placeholder like 'data:image/%'));

-- All four are set together or none is.
alter table public.clc_events drop constraint if exists clc_events_own_cover_complete;
alter table public.clc_events add constraint clc_events_own_cover_complete check (
  (cover_path is null and cover_thumb_path is null and cover_width is null and cover_height is null)
  or (cover_path is not null and cover_thumb_path is not null and cover_width is not null and cover_height is not null)
);
