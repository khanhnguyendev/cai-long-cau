# Event activities and app links

**Status:** agreed on 2026-12-07. Activities are built (migration `0008`, admin editor, "Các hoạt động" on the event page). The app link API is built in `src/platform/server/activityLinks.ts` and used by `badminton-tour` (2026-12-08). Not built yet: the "Xem bảng đấu" / "Xem kết quả" button on the event page, and attendee notes written by apps. The activity link replaces the single `app_id` / `app_ref` pair on `clc_events`.

## Why

One event is often a whole trip with several parts in different places:

- **Sadecminton** (25–26/07/2026): the badminton tournament at Sân cầu lông – cafe CAVAN in the afternoon, then a Gala Dinner in the evening.
- **Cái Lồng Câu Tournament 2026** (04–06/12/2026, Tây Ninh): charity work at the children's centre in the morning, the tournament in the afternoon, then a Gala Dinner.

Today an event has one `location_name` and one app link, so it can't describe these parts. Apps also need to attach to an event:

- The planned badminton app (`badminton-tour`) should link to the event it is played at.
- A Ma Sói night should be able to link to an event too, or stand alone.

## Model

**Event (`clc_events`, existing): the whole trip.**
- `starts_at` / `ends_at` cover the whole trip.
- `location_name` becomes the general area, for example "Sa Đéc, Đồng Tháp".
- Recap, photos, attendees, sign-up and check-in stay on the event.

**Activity (new table `clc_event_activities`): one part of an event.**

| Column | Notes |
|---|---|
| `id` | uuid |
| `event_id` | references `clc_events`, `on delete cascade` |
| `sort` | display order |
| `kind` | `badminton` \| `gala` \| `game` \| `charity` \| `other` (picks the icon) |
| `title` | "Thi đấu cầu lông", "Gala Dinner" |
| `starts_at`, `ends_at` | `ends_at` optional |
| `location_name`, `location_url` | the venue and its map link |
| `result` | short text, e.g. "Vô địch: Đội 2". Written by hand or by the linked app. |
| `app_id`, `app_ref` | optional link to an app object. Unique index on (`app_id`, `app_ref`). |

RLS is enabled with no policies, the same as the other `clc_*` tables.

**Event page.** A new section "Các hoạt động" sits between the header and the recap. Each activity shows its time, its venue with a map link and its result. A linked activity also gets a button: "Xem bảng đấu" while it is live, "Xem kết quả" when it is done.

**Admin.** The event editor has an activity list: add, reorder, edit, delete. Saving an activity never changes its app link; only apps set it, and the editor only shows that one exists.

## App links

- **Optional both ways.** An activity can exist without an app. An app object (a tournament, a Ma Sói room) can exist without an event.
- **One source of truth.** The link lives on the activity row (`app_id`, `app_ref`). An app finds its event by looking up its own (`app_id`, `app_ref`).
- **Boundary.** Apps must not import from `src/hub/`. They use the link API in `src/platform/server/activityLinks.ts`:
  - `listLinkableActivities(appId, appRef, kind?)`: activities with no link yet, plus the one linked to this app object
  - `linkedActivity(appId, appRef)`: the linked activity and its event, or null
  - `linkActivity(activityId | null, appId, appRef)`: link, move or (with null) unlink; one activity per app object
  - `writeActivityResult(appId, appRef, result)`: write the result text of the linked activity
- Writes from apps call `revalidateTag('clc-hub', { expire: 0 })` (route handlers can't use `updateTag`).
- Attendee notes (`attendeeNotes`) are not part of the API yet.

### Badminton (`badminton-tour`, built)

- **In the tournament admin** (tab "Sự kiện"), an admin picks an existing activity to link, or unlinks it. Creating the activity itself is still done in the event editor.
- **When the tournament ends,** the app writes the podium to `result` (e.g. "Vô địch: Team 1 · Á quân: Team 3 · Hạng 3: Team 4").
- Not built yet: attendee notes on the event, such as "Vô địch", "Hạng 2", "Trọng tài".

### Ma Sói (`werewolf`)

- **A room can be linked** to an activity with `kind = 'game'` on an existing event.
- **A night can also be its own event,** with kind `game_night` and one activity.
- **Rooms are deleted after 12 h idle,** so the link must not depend on the room existing. When a linked game ends, write a summary to `result`: the winning side, the GM and the players. After that, `app_ref` may point to nothing.

## Migration plan

1. Done: `0008_clc_event_activities.sql` creates the table and copies any non-null `app_id` / `app_ref` from `clc_events` into an activity (there were none).
2. Done: the activity editor and the event page section.
3. Drop `app_id` / `app_ref` from `clc_events` in a later migration, once no code reads them.

## Data entered (2026-12-07)

**Sadecminton (`sadecminton-2026-07`)**
- Event location: "Sa Đéc, Đồng Tháp".
- Thi đấu cầu lông: 25/07 13:00–16:30, Sân cầu lông – cafe CAVAN, map https://share.google/x04X3dduSAugukmfb
- Gala Dinner: 25/07 18:30, Sadec Garden (also where the group stayed).

**Cái Lồng Câu Tournament 2026 (`cai-long-cau-tournament-2026-12`)**
- Thiện nguyện: 05/12 08:00–10:30, Trung tâm Bảo trợ nạn nhân chất độc da cam tỉnh Tây Ninh.
- Thi đấu cầu lông: 05/12 13:00–17:00, Sân cầu lông Đậu Đậu, 2 Hẻm 2 Huỳnh Công Giản, Tây Ninh.
- Gala Dinner: 05/12 18:30, The Q, Tây Ninh.
