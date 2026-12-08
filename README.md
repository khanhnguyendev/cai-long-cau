# CLC · Cái Lồng Câu

Web apps for the CLC group, played together in one room. Vietnamese UI, mobile-first. One Next.js deployment on Vercel and one shared Supabase project serve every app.

| App | id / URL | Status |
|---|---|---|
| Ma Sói (Werewolf GM + phones + TV) | `werewolf` → `/werewolf` | live |
| Giải cầu lông (badminton tournament scoring) | `badminton-tour` → `/badminton-tour` | planned |

## Home page (`/`): apps + group history

- **App shortcuts** from [`src/apps/registry.ts`](src/apps/registry.ts).
- **"Hành trình của nhóm":** every past event / tournament / game night / trip, newest first and grouped by year, with a filter by type. Each card shows the cover photo, date, location, a one-line summary, the photo count and who attended. `/events/<slug>` shows the full recap, the time range, a map link, the photo gallery (full-screen viewer: swipe, arrow keys, Esc) and the attendee list with notes ("Vô địch", "Quản trò"…).
- **"Lịch sử tham dự":** members ranked by how many events they attended; tap one to see which events.
- **Display toggles** (in `/admin`):
  - Global "Hiện lịch sử người tham dự" hides the attendance section and every attendee list.
  - Each event has its own "Hiện người tham dự" switch. A hidden list is also left out of members' histories.
  - "Công khai" off keeps an event as a hidden draft.

**Accounts (`/me`).** Members sign in with Google (Supabase Auth, cookie session via `@supabase/ssr`; separate from the games' anonymous device session). The first time, they pick their name in the member list or ask for a new one; an admin approves it (Quản trị → Tài khoản). One member belongs to at most one approved account.

**Sign-up and check-in.** An admin turns on "Mở đăng ký" for an event (optional deadline). The event then shows under "Sắp diễn ra" on the home page, and approved members tap "Đăng ký tham gia" on its page; the list of who signed up is public (it follows the attendee visibility toggles). At the venue the admin opens "Mở QR check-in" on a phone or TV: the QR changes every minute and stays valid 10 minutes (HMAC with the event's own `checkin_secret`). Scanning it, signing in and tapping "Check-in" marks the member present, signs them up if they weren't, and adds them to the event's attendee list. Arrivals show live on the QR screen.

**Admin (`/admin`).** Sign in with a Google account whose email is in `clc_admins`. Admins add or remove other admin emails in Quản trị → Cài đặt. Add the first one once in Supabase (SQL editor or Table editor): `insert into public.clc_admins (email) values ('you@gmail.com');`. From there you can:
- Create and edit events.
- Upload photos (several at once), reorder them, caption them, pick the cover.
- Tick attendees, add new members inline, and manage members.
- Approve or unlink member accounts, open sign-ups, run the check-in QR.

**Photos** live in Supabase Storage (public bucket `clc-media`, 5 MB per file):
- The browser shrinks each photo before upload: a full image (≤ 2048 px) and a thumbnail (≤ 640 px), as WebP, or JPEG on old Safari. GPS/EXIF metadata is dropped.
- Upload goes straight from the browser to Storage through short-lived signed upload URLs issued to the admin, so photos never pass through Vercel's request-size limit.
- Deleting a photo or an event also deletes its files.

**Caching.** Public pages read through `'use cache'` (tag `clc-hub`, lifetime 1 day). Every admin change calls `updateTag('clc-hub')`, so it appears immediately.

**Activities.** An event holds activities (tournament, gala dinner…), each with its own time, venue and result, shown as "Các hoạt động" on the event page and edited in `/admin` (table `clc_event_activities`). Apps can link to an activity or stand alone: `badminton-tour` links through `src/platform/server/activityLinks.ts` and writes its podium to the activity's result. Read [docs/event-activities.md](docs/event-activities.md) before touching `app_id` / `app_ref` or building an app that links to events.

## Repository layout

```
src/
  app/                          Next.js routes (thin: pages + route handlers only)
    page.tsx                    CLC home: app shortcuts + event history + attendance
    events/[slug]               public event page (recap, photos, attendees)
    admin/…                     hub admin (Google accounts listed in clc_admins)
    me                          account: Google sign-in, claim your member name, your events
    events/[slug]/checkin       QR check-in landing
    auth/callback               Google OAuth return (stores the cookie session)
    werewolf/…                  Ma Sói pages        (/werewolf, /werewolf/r/CODE/{gm,play,screen}, /werewolf/j/CODE, /werewolf/rejoin)
    api/werewolf/…              Ma Sói API          (/api/werewolf/rooms/…, /api/werewolf/rejoin)
    badminton-tour/…            badminton pages     (/badminton-tour, /badminton-tour/t/SLUG/{screen,bracket,ref,admin})
    api/badminton-tour/…        badminton API       (/api/badminton-tour/tournaments, /api/badminton-tour/t/SLUG/…)
    api/cron/expire             shared daily cleanup, runs every app's job from src/apps/cron.ts
  platform/                     shared by every app: never imports from src/apps
    server/                     supabaseAdmin (service role, server-only), auth (anonymous-user check),
                                userSession (Google cookie session), http helpers
    client/                     browser Supabase client + session restore, api() fetch wrapper with server clock
    live.ts                     LiveItem: one entry of the hub's "Đang diễn ra" block
    ui/ui.tsx                   design-system components (Button, Card, Modal, Countdown, SeatPicker, …)
  hub/                          the CLC home's history feature (events, photos, members)
    server/                     cached reads (data.ts), viewer + accounts (account.ts), admin reads (admin.ts),
                                admin actions (actions.ts), member actions (memberActions.ts), QR tokens (checkinToken.ts)
    components/, admin/         public UI, admin UI (client-side photo resize in admin/images.ts)
  apps/
    registry.ts                 list of apps shown on the hub
    cron.ts                     cleanup jobs per app
    live.ts                     what each app has going on now (the hub's "Đang diễn ra"), from <app>/server/live.ts
    werewolf/                   everything specific to Ma Sói
      engine/                   pure rules engine + tests (no I/O)
      server/                   room store, projections → views, broadcast, zod schemas, table names
      client/                   useRoom hook
      components/               GM, player, screen and home UI
      topics.ts                 Realtime topic names
    badminton-tour/             team badminton tournaments (see docs/badminton-tour.md)
      engine/                   pure engine: config schema, presets, scoring, ties, schedule, standings, fold
      server/                   event log store (CAS append), per-match referees + admin access
      client/, components/      live hook, i18n (vi/en), admin, referee, /screen, /bracket
supabase/migrations/
  0001_platform.sql             shared conventions + extensions
  0002_werewolf.sql             werewolf_* tables, Realtime policy, werewolf_expire()
  0003_clc_hub.sql              clc_* tables (events, photos, people, settings) + Storage bucket clc-media
  0004_clc_accounts.sql         clc_admins, clc_accounts, clc_event_enrollments, enroll/check-in columns on clc_events
  0005–0007                     photo blurred previews, own event cover, cover fit
  0008_clc_event_activities.sql clc_event_activities (the parts of an event)
  0009_badminton_tour.sql       badminton_tour_* tables (append-only event log), append function, Realtime policy
  0005_clc_photo_placeholder.sql  blurred preview (data: URL) per photo
src/proxy.ts                    refreshes the Google session cookie on hub pages
```

## Conventions for a new app (e.g. `badminton-tour`)

1. **Pick an id** in kebab-case: `badminton-tour`. It is the folder name in `src/apps/` and `src/app/`, the URL prefix, the API prefix `/api/badminton-tour/…` and the Realtime topic prefix `badminton-tour:`.
2. **Database:** add `supabase/migrations/000N_badminton_tour.sql`. Prefix every table and function with the id in snake_case (`badminton_tour_*`). Enable RLS on every table. By default add no anon/authenticated policies and access data through route handlers with `supabaseAdmin()`. If the app uses Realtime, add its own policy on `realtime.messages` limited to `realtime.topic() like 'badminton-tour:%'`.
3. **Code:** put app code in `src/apps/badminton-tour/` and keep `src/app/badminton-tour/…` and `src/app/api/badminton-tour/…` thin. Reuse `@/platform/*` for auth, fetch, the Supabase clients and UI components. Anything two apps need goes into `src/platform`. Apps never import from each other.
4. **Register** the app in `src/apps/registry.ts` (hub card). Add a cleanup job to `src/apps/cron.ts` if it stores temporary data.
5. **Identity** is shared: one anonymous Supabase user per device across all apps (storage key `clc-auth`, cookie `clc_rt`).

---

# App: Ma Sói (`werewolf`)

Runs a face-to-face game of Werewolves of Miller's Hollow. It has three surfaces in one room:

| Surface | URL | Who |
|---|---|---|
| Player phone | `/werewolf/r/CODE/play` (QR → `/werewolf/j/CODE`) | each player |
| GM phone | `/werewolf/r/CODE/gm` | the game master (quản trò) |
| Shared screen | `/werewolf/r/CODE/screen` | TV / iPad, read-only, public info only |

Stack: Next.js 16 (App Router, route handlers) on Vercel, with Supabase for Postgres, Realtime private channels + Presence, and Anonymous Auth.

## How it works (security model)

- **The server is the single source of truth.** All game state is one JSONB document per room (`werewolf_rooms.state`) with a `version` column. Every action goes through `POST /api/werewolf/rooms/:code/action`, is schema-checked (zod), then validated by the pure rules engine (`src/apps/werewolf/engine`), and is written with compare-and-swap on `version`.
- **Clients only receive projections:**
  - `projectGM` (everything) for the GM.
  - `projectPublic` for the TV.
  - `projectPlayer(seat)` for a phone: its own role and private results only. Dead players get public info plus the dead chat, and all roles only if the GM turns on that toggle.
- **Realtime carries no game data.** The server broadcasts `{v: version}` pings on private channels (`werewolf:room:<id>`, `werewolf:seat:<id>:<seat>`, `werewolf:gm:<id>`), and each client then refetches its own projection from `/view`. Only audiences whose projection changed get a ping, so a night action never lights up other phones.
- **RLS:** tables have RLS enabled with no anon policies, so only the service role (server) can read or write them. Realtime channel access is authorized by an RLS policy on `realtime.messages` (`werewolf_can_join_topic`).
- **Identity:** each device signs in anonymously (Supabase Anonymous Auth). The session lives in localStorage, and the refresh token is mirrored in a cookie. Reopening the page restores the seat and role. To move to another device, the GM issues a one-time 6-digit rejoin code (Players tab → "Mã vào lại").
- **Timers without a server process:** deadlines are stored in state. The GM phone and the TV call the idempotent `/tick` endpoint when a deadline passes, and every 2 s during an auto night.
- **Auto night:** every role in the deck gets its step, even if dead or absent (a decoy step with a random 7–16 s duration). An acting player's step also ends no earlier than a random minimum, so timing reveals nothing. A step with no action by the deadline is skipped, and the GM can act instead.

## Setup (shared Supabase project, done once for all CLC apps)

### 1. Supabase project
1. Create a project at [supabase.com](https://supabase.com) (the free tier is enough).
2. **Authentication → Sign In / Providers → enable "Allow anonymous sign-ins".**
3. **Authentication → Rate Limits:** raise *"Anonymous sign-ins per hour"* (default 30 per IP). A whole room on one Wi-Fi shares an IP; 100 is a good value.
4. **Realtime → Settings:** turn **off** "Allow public access", so only private (authorized) channels work.
5. **Google sign-in** (hub accounts and /admin):
   - Google Cloud Console → APIs & Services → Credentials → *Create OAuth client ID* (Web application). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
   - Supabase → Authentication → Sign In / Providers → **Google**: enable, paste the client ID and secret.
   - Supabase → Authentication → URL Configuration: Site URL = your production URL; Redirect URLs: `https://<your-domain>/auth/callback`, `http://localhost:3000/auth/callback` (and `https://*-<team>.vercel.app/auth/callback` for previews).
6. Run the migrations in order, either:
   - SQL editor: paste and run each file in `supabase/migrations/` (`0001_platform.sql` … `0009_badminton_tour.sql`), or
   - CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.

### 2. Environment variables
Copy `.env.example` to `.env.local` and fill it in (Supabase → Project Settings → API):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...        # anon / publishable key
SUPABASE_SERVICE_ROLE_KEY=...            # service_role / secret key — server only
CRON_SECRET=<long random string>
```

### 3. Run locally
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # all apps' unit tests (werewolf: rules engine, leak tests, 40 randomized bot games)
```
To use phones on the same Wi-Fi, open `http://<your-LAN-IP>:3000`. If Next warns about cross-origin dev requests, add `allowedDevOrigins` to `next.config.ts`.

### 4. Deploy to Vercel
1. Push the repo and import it in Vercel.
2. Add the 4 env vars (Production + Preview). `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` must **not** have the `NEXT_PUBLIC_` prefix. `CLC_ADMIN_PASSCODE` is no longer used and can be deleted.
3. Deploy. `vercel.json` schedules `/api/cron/expire` daily: it runs every app's cleanup job (werewolf: deletes rooms idle for more than 12 h; requests to an idle room are also refused with `410`).

## Werewolf: demo mode (no extra devices)
`/werewolf` → **"Chế độ thử (8 người chơi mẫu)"** creates a room with 8 bot seats and a suggested Basic deck.
- GM tab → **Người chơi** → "Mở" opens any bot's phone view in a new tab (`/werewolf/r/CODE/play?as=<seat>`; allowed only for the GM of a demo room).
- "Bot tự hành động" / "Bot bỏ phiếu" makes bots act on whatever is waiting on them.
- Open `/werewolf/r/CODE/screen` in another tab for the TV view.

## Werewolf: acceptance test (real Supabase)
With the app running (`npm run dev` or a deployment):
```bash
BASE_URL=http://localhost:3000 npm run e2e
```
`scripts/e2e.ts` creates 5 anonymous devices: GM, TV and 3 phones. The GM adds 3 phone-less seats. The script plays two full nights in **manual** and in **auto** mode and checks:
- no player or TV response contains a hidden role, night actions or GM log, and a player cannot read the GM view or another seat;
- closing and reopening a player (fresh client, stored session) restores seat and role;
- recaps reach the TV and phones only after "Chiếu lên TV" / "Gửi người chơi";
- dead players cannot vote, and living players cannot read the dead chat.

Manual check in the network inspector: WebSocket frames contain only `{"v":N}`, and each `/view` response contains only that device's projection.

## Werewolf: rules implemented
28 roles:
- **Wolves:** Ma Sói, Sói Hắc Ám, Sói Cha Nguyền.
- **Village:** Dân Làng, Tiên Tri, Phù Thủy, Thợ Săn, Thần Tình Yêu, Cô Bé, Bảo Vệ, Già Làng, Kẻ Thế Mạng, Thằng Ngốc, Hai Chị Em, Ba Anh Em, Cáo, Người Dắt Gấu, Hiệp Sĩ Kiếm Rỉ, Thẩm Phán Nói Lắp, Người Hầu Tận Tụy, Diễn Viên, Quạ.
- **Ambiguous / loners:** Chó Sói, Đứa Trẻ Hoang, Kẻ Trộm, Sói Trắng, Người Thổi Sáo, Thiên Thần.

Decks: Basic, Advanced and Full presets, plus per-role counts with blocking errors and warnings.

**Night mechanics:**
- Elder's 2 lives; the village loses all powers if the village kills the Elder.
- Knight's rust; the Bear Tamer's growl.
- Fox loses the power on a miss.
- Cursed Wolf-Father infection; Big Bad Wolf's extra kill.
- White Werewolf on even nights.
- Piper and charmed players.
- Wild Child turning; Wolf-Hound choice.
- Thief's 2 extra cards; Actor's 3 borrowed cards.
- Little Girl's peek in auto mode: sees one wolf; 20 % chance the wolves learn her name.

**Day mechanics:**
- Captain election; the Captain's vote counts ×2 and breaks ties; a successor is named on death.
- Secret ballot. A blank vote is allowed on day 1 only. A missed vote counts as blank and is shown publicly. If blanks ≥ the top count, nobody is lynched.
- Ties: revote, then nobody; or the Scapegoat dies.
- House rule: defense, then a live/die vote.
- Village Idiot: survives the lynch but loses the vote.
- Stuttering Judge's second vote; Devoted Servant.

**GM toggles:**
- Reveal roles on death; show the wolf count.
- Public vote; dead players see all roles.
- Large-text script.
- Guard + Witch on the same target (survives / dies).
- Auto-show recaps.
- Wolves win on parity.

---

# App: Giải cầu lông (`badminton-tour`)

Runs amateur team badminton tournaments: setup, schedule, live scoring by referees, standings, placement or knockout ties, a live score screen and a bracket screen. Every rule (scoring, tie format, stages, tiebreakers) is config data read by a pure engine, so the next tournament needs no code change. The design, the config schema and the full reference config are in [docs/badminton-tour.md](docs/badminton-tour.md).

| Surface | URL | Who |
|---|---|---|
| List / create | `/badminton-tour` | everyone; admins create from a preset |
| Overview | `/badminton-tour/t/SLUG` | public |
| Live scores | `/badminton-tour/t/SLUG/screen` (`?rotate=20` on a TV) | audience on TV, iPad, phone |
| Bracket | `/badminton-tour/t/SLUG/bracket` (`?team=t2`) | every team |
| Referee pad | `/badminton-tour/t/SLUG/ref` | the referee of each match (QR code or assigned email) |
| Admin | `/badminton-tour/t/SLUG/admin` | Google accounts in `clc_admins` |

## Badminton: run a tournament
1. Apply migration `0009_badminton_tour.sql` (once per Supabase project).
2. Sign in as an admin, open `/badminton-tour` → **Tạo giải**, pick a preset (e.g. "Cái Lồng Câu 2026") and a slug.
3. In **Admin**: fill in the teams and players (**Đội & VĐV**), give each match its referee (**Trọng tài**: a single-use QR code, or a Google email), optionally link the event activity (**Sự kiện**).
4. Referees scan their match's QR and type their name (or sign in with the assigned Google account), then score on `/ref`. Put `/screen` on the TV.
5. Fix a wrong score in **Kết quả** (quick entry or correction). When the last tie is done, **Kết thúc giải** writes the podium to the linked event.

**The next tournament:** start from the closest preset, then change the rules in the admin **Cấu hình** tab (JSON, checked as you type). Docs: [Rule changes by config only](docs/badminton-tour.md#rule-changes-by-config-only). A format you will reuse can become a preset in `src/apps/badminton-tour/engine/presets.ts`.

## Badminton: local development
`.env.local` points at production, so test against a local Supabase (`npx supabase start`, Docker required):
```bash
npx supabase migration up --local
# with the local URL and keys from `npx supabase status`:
npm run seed:badminton -- --preset cai-long-cau-2026 --slug demo-2026
npm run dev
npm test                      # engine: scoring, ties, schedules, standings, full simulated tournament
```
`seed:badminton` refuses a non-local Supabase unless `--allow-remote`. The repo is public, so presets only carry placeholder players: copy `scripts/badminton-tour/rosters/<preset>.example.json` to `<preset>.local.json` (git-ignored) to seed real names locally.

**Acceptance test** (local Supabase, app on port 3100, two seeded tournaments `demo-2026` and `demo-bo3`, see the header of the script):
```bash
BASE_URL=http://localhost:3100 node scripts/badminton-tour/e2e.mts [--shots <dir>]
```
It plays the whole reference tournament: two referees score two courts at once while a TV shows `/screen` (both cards must update independently over Realtime), then the polling fallback with the WebSocket blocked, admin quick entry, standings → placement ties → podium on `/bracket`, and a best-of-3 tournament set up by config only.

## Platform review (screenshots of every flow)

`docs/review/` is a browsable sheet of every main screen of the hub, Ma Sói and Giải cầu lông, captured by `npm run review:capture` (Playwright, local Supabase only) and published as a review artifact. Update it in the same PR whenever a screen is added, removed or changed. See [docs/review/README.md](docs/review/README.md).
