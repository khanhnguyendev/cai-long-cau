-- How the event's own cover fills its frame: 'cover' crops it to fill (photos, banners),
-- 'contain' shows the whole image (logos, posters) over a blurred backdrop of itself.
-- Only the own cover uses it; a cover picked from the photos always fills.
alter table public.clc_events add column if not exists cover_fit text not null default 'cover'
  check (cover_fit in ('cover', 'contain'));
