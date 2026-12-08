# Badminton tour (`badminton-tour`)

**Status:** built on 2026-12-08 (branch `feat/badminton-tour`, migration `0009`). The root `DESIGN.md` is the visual design system for every CLC app; this file is the design of the app itself.

The app runs amateur **team** badminton tournaments end to end: setup, schedule, live scoring by referees on phones, standings, placement or knockout ties, a live screen for the audience and a bracket screen. The first tournament is **Cái Lồng Câu Tournament 2026** (05/12/2026, Tây Ninh).

The main rule of the design: **every tournament rule is config data.** A pure engine reads the config and the event log and derives everything else. The next tournament can change the scoring, the tie format, the stages or the tiebreakers without a code change (see [Rule changes by config only](#rule-changes-by-config-only)).

## Screens

| URL | Who | What |
|---|---|---|
| `/badminton-tour` | everyone; admins can create | tournament list; "Tạo giải" from a preset |
| `/badminton-tour/t/<slug>` | public | overview: schedule by round, tie details, standings with "Vì sao?", podium |
| `/badminton-tour/t/<slug>/screen` | public (TV, iPad, phone) | **live scores**: one card per court for every match in play at once, latest results, standings, placement ties. `?rotate=20` alternates with the bracket every 20 s on a TV, but stays on (or goes back to) live scores while points are coming in. |
| `/badminton-tour/t/<slug>/bracket` | public | "Sơ đồ giải": rounds, results grid (team × team), standings (marked provisional until the stage ends), placement/knockout ties, podium. "Đội của tôi" highlights one team's path (`?team=t2`, or saved on the device). |
| `/badminton-tour/t/<slug>/ref` | the match's referee | scan the match QR (type a name) or sign in with the assigned email; your matches, then two big score tiles with − / +, walkover, retire. Shows the server, game point and "next point wins" from the engine. |
| `/badminton-tour/t/<slug>/admin` | admins | results (quick final score, corrections, organizer decisions), teams and players, config editor with readable errors, referees per match (QR or email), event link, finish/reopen, delete, audit log |

The UI is Vietnamese by default with an English toggle (`?lang=en`, saved on the device). The engine never returns text, only error codes (`err.<code>`), so every message is translated in `src/apps/badminton-tour/i18n/messages.ts`.

On a TV (≥ 1280 px) `/screen` follows the poster: live court cards on top, then three columns (results, standings, placement). On an iPad it uses two columns, and on a phone everything is stacked.

## Architecture

It follows the same pattern as Ma Sói: pure engine → server store → version pings over Realtime.

```
src/apps/badminton-tour/
  engine/        pure TS, no I/O, no React (tested in engine/__tests__)
    config.ts      zod schema + types, parseConfig() → path-based errors, CONFIG_SCHEMA_VERSION
    presets.ts     the reference tournament + 3 common formats
    scoring.ts     points → games → match; win-by, cap, best-of-N, change ends, walkover, retire
    tie.ts         tie result from its matches; majority or total points; dead rubbers on/off
    schedule.ts    circle-method round robin (byes), groups, knockout, placement, manual rounds; stable ids
    standings.ts   table + ordered tiebreakers + "why" trail
    tournament.ts  event schema, fold(events) → TournamentState, validateEvent(role)
  server/        store (load, cached log, CAS append, ping), access (admin, per-match referees: QR device cookie or email), http
  client/        useTournament (view + Realtime ping + polling fallback), i18n, api, format
  components/    Admin, Referee, LiveScreen, Bracket, Board, Overview, Home, shared
src/app/badminton-tour/…          thin pages
src/app/api/badminton-tour/…      thin route handlers
src/platform/server/admin.ts      isAdminEmail / getAdminUser (moved from the hub so apps can use it)
src/platform/server/activityLinks.ts  event links (see docs/event-activities.md)
src/platform/server/realtime.ts   broadcast() shared with Ma Sói
supabase/migrations/0009_badminton_tour.sql
```

## Data model

Two tables, RLS on, **no policies**: only the server (service role) reads and writes them.

- `badminton_tour_tournaments`: `id`, `slug` (unique), `title`, `status` (`setup | live | finished`), `head_seq`, `referee_secret` (`referee_pin_hash` unused since 0010), `created_by`, timestamps.
- `badminton_tour_events`: primary key (`tournament_id`, `seq`), `type`, `payload` jsonb, `actor` (`admin:<email>` or `referee:<device>`), `created_at`. **Append-only:** a trigger rejects UPDATE and DELETE (DELETE is allowed only when the tournament itself is deleted, by cascade).

`badminton_tour_append(tournament, expected_seq, type, payload, actor, status, title)` inserts `seq = head_seq + 1` and moves `head_seq` in one statement (compare-and-swap). On a clash the server reloads the log, validates again and retries (up to 5 times).

**State is never stored.** Every view is `derive(foldEvents(events))`. A tournament has about 1–2k events and the fold takes a few ms. So standings are always recomputed, and a correction anywhere is reflected everywhere. The server keeps an in-memory copy of each log and only fetches the new rows.

### Events

| Type | Who | Payload |
|---|---|---|
| `config_set` | admin | the whole config; `regenerate: true` is needed once play has started |
| `match_started` | referee, admin | match, first server |
| `point` | referee, admin | match, side |
| `undo` | referee, admin | match (removes the last point of that match) |
| `walkover`, `retire` | referee, admin | match, winning side |
| `match_result_set` | admin | match, final games (quick entry or correction) |
| `match_reset` | admin | match, reason |
| `lineup_set` | admin | tie, team, players (for `pick: "captain"` lineups) |
| `rank_decided` | admin | stage, group, order (the "organizer decides" tiebreaker) |
| `tournament_finished`, `tournament_reopened` | admin | – |

`validateEvent(log, state, event, role)` checks every event before it is stored: the role, whether the match exists and has its teams, whether it is already over, whether a final score is valid under its scoring rule (25–24 is rejected), and whether the tournament is finished.

**Stable ids.** Ties are `<stage>:r<n>:<home>-<away>` (round robin, groups), `<stage>:<pair>` (placement), `<stage>:k<round>:<pos>` and `<stage>:third` (knockout). Matches are `<tie>:<code>`. After a regenerate, results whose ids still exist are kept, and the rest are listed as orphans in the admin view.

## Engine API

```ts
parseConfig(input, lang)         // → { ok: true, config } | { ok: false, issues: [{ path, message }] }
computeMatch(record, rule)       // points/result/walkover/retire → games, winner, server, game point, change ends
computeTie(format, outcomes)     // → status, matches/games/points per side, decided, winner
buildSkeleton(config)            // → stages, ties, order (teams may still be sources like "Hạng 1 · Vòng loại")
computeStandings(teams, ties, rules, manual)  // → rows, steps ("why" trail), unresolved groups
foldEvents(events) / applyEvent(log, event)
derive(log)                      // → TournamentState: stages, tables, ties, matches, courts (live + next), podium, orphans
validateEvent(log, state, event, role)  // → error code | null
```

Later stages fill in automatically: a placement or knockout tie whose source is `{ stage: "rr", rank: 1 }` gets its team once that stage is finished and its ranking is resolved (or decided by the organizer).

### Standings and tiebreakers

`ranking.order` is a list of criteria applied in order: `points`, `ties_won`, `head_to_head`, `matches_won`, `match_diff`, `game_diff`, `point_diff`, `points_scored`, `manual`. When a criterion splits a group of level teams, the order **restarts from the top inside each sub-group** (BWF). With `headToHead: "two_only"`, head-to-head only separates exactly two level teams; with `"mini_league"` it ranks the level teams by their matches against each other. Every step goes into the "Vì sao?" trail shown next to each team.

## Config schema

```ts
{
  schemaVersion: 1,
  meta: { name, tagline, date, venue, referees: string[], courts: [{ id, name }],
          branding?: { primary, accent, background, logo } },
  slots: string[],                        // player slots per team, e.g. ["A","B","C","D","E"]
  teams: [{ id, name, players: { [slot]: name } }],
  scoring: { [id]: { bestOf /* odd */, pointsToWin, winBy, cap /* or null */,
                     changeEndsAt /* or null */, walkoverCountsPoints } },
  tieFormats: { [id]: {
    matches: [{ code, discipline: "MD"|"WD"|"XD"|"MS"|"WS",
                lineup: { slots: string[] } | { pick: "captain", players: number },
                scoring: <scoring id> }],
    decide: "majority" | "total_points",
    playDeadRubbers: boolean } },
  ranking: { points: { win, draw, loss }, order: Criterion[], headToHead: "two_only"|"mini_league" },
  stages: Stage[]
}

Stage =
  | { type: "round_robin", id, name, tieFormat, teams: "all"|id[], legs: 1|2,
      schedule: "circle" | { rounds: [[home, away] | { home, away, court? }][] } }
  | { type: "groups", id, name, tieFormat, legs, groups: [{ id, name, teams }] }
  | { type: "knockout", id, name, tieFormat, entrants: Source[] /* power of 2 */, thirdPlace }
  | { type: "placement", id, name, tieFormat,
      pairs: [{ id, name, home: Source, away: Source, places: [winner, loser] }] }

Source = { team } | { stage, rank, group? } | { winnerOf: tieId } | { loserOf: tieId }
```

On top of the zod shape, `parseConfig` checks the meaning: ids are unique, every reference exists (scoring, tie format, slot, team, stage, group), sources only point to earlier stages, a manual round robin plays each pair the expected number of times, knockout entrants are a power of 2, and so on. Errors are returned per path, in Vietnamese or English, and the admin config editor shows them while you type.

### Reference config: Cái Lồng Câu 2026

This is the preset `cai-long-cau-2026` (`engine/presets.ts`), transcribed from the poster. The repo is public, so players are placeholders. The real roster goes in a git-ignored file (see the README) or is typed in the admin "Đội & VĐV" tab.

```json
{
  "schemaVersion": 1,
  "meta": {
    "name": "CÁI LỒNG CÂU TOURNAMENT",
    "tagline": "Smash for a cause",
    "date": "2026-12-05",
    "venue": "Tây Ninh",
    "referees": [],
    "courts": [
      {
        "id": "c1",
        "name": "Sân 1"
      },
      {
        "id": "c2",
        "name": "Sân 2"
      }
    ],
    "branding": {
      "primary": "#0b2a5b",
      "accent": "#e8a922",
      "background": null,
      "logo": null
    }
  },
  "slots": ["A", "B", "C", "D", "E"],
  "teams": [
    {
      "id": "t1",
      "name": "Team 1",
      "players": {
        "A": "VĐV 1A",
        "B": "VĐV 1B",
        "C": "VĐV 1C",
        "D": "VĐV 1D",
        "E": "VĐV 1E"
      }
    },
    {
      "id": "t2",
      "name": "Team 2",
      "players": {
        "A": "VĐV 2A",
        "B": "VĐV 2B",
        "C": "VĐV 2C",
        "D": "VĐV 2D",
        "E": "VĐV 2E"
      }
    },
    {
      "id": "t3",
      "name": "Team 3",
      "players": {
        "A": "VĐV 3A",
        "B": "VĐV 3B",
        "C": "VĐV 3C",
        "D": "VĐV 3D",
        "E": "VĐV 3E"
      }
    },
    {
      "id": "t4",
      "name": "Team 4",
      "players": {
        "A": "VĐV 4A",
        "B": "VĐV 4B",
        "C": "VĐV 4C",
        "D": "VĐV 4D",
        "E": "VĐV 4E"
      }
    }
  ],
  "scoring": {
    "rally25": {
      "bestOf": 1,
      "pointsToWin": 25,
      "winBy": 2,
      "cap": 30,
      "changeEndsAt": null,
      "walkoverCountsPoints": true
    }
  },
  "tieFormats": {
    "team3": {
      "matches": [
        {
          "code": "AB",
          "discipline": "MD",
          "lineup": {
            "slots": ["A", "B"]
          },
          "scoring": "rally25"
        },
        {
          "code": "DE",
          "discipline": "MD",
          "lineup": {
            "slots": ["D", "E"]
          },
          "scoring": "rally25"
        },
        {
          "code": "AC",
          "discipline": "MD",
          "lineup": {
            "slots": ["A", "C"]
          },
          "scoring": "rally25"
        }
      ],
      "decide": "majority",
      "playDeadRubbers": true
    }
  },
  "ranking": {
    "points": {
      "win": 1,
      "draw": 0,
      "loss": 0
    },
    "order": ["points", "head_to_head", "match_diff", "point_diff", "points_scored", "manual"],
    "headToHead": "two_only"
  },
  "stages": [
    {
      "id": "rr",
      "name": "Vòng loại",
      "type": "round_robin",
      "tieFormat": "team3",
      "teams": "all",
      "legs": 1,
      "schedule": {
        "rounds": [
          [["t1", "t2"], ["t3", "t4"]],
          [["t1", "t3"], ["t2", "t4"]],
          [["t1", "t4"], ["t2", "t3"]]
        ]
      }
    },
    {
      "id": "final",
      "name": "Vòng tranh hạng",
      "type": "placement",
      "tieFormat": "team3",
      "pairs": [
        {
          "id": "p12",
          "name": "Chung kết Nhất / Nhì",
          "home": {
            "stage": "rr",
            "rank": 1
          },
          "away": {
            "stage": "rr",
            "rank": 2
          },
          "places": [1,2]
        },
        {
          "id": "p34",
          "name": "Tranh hạng Ba / Tư",
          "home": {
            "stage": "rr",
            "rank": 3
          },
          "away": {
            "stage": "rr",
            "rank": 4
          },
          "places": [3,4]
        }
      ]
    }
  ]
}
```

The other presets:

| Preset | Format |
|---|---|
| `standard-bo3-21` | 4 teams round robin, 3-match ties, best of 3 games to 21 (BWF scoring), 1v2 / 3v4 placement |
| `groups-6-semis` | 6 teams in 2 groups of 3, 5-match ties (MS, WS, MD, WD, XD) that stop at 3 wins, crossed semi-finals, final and third place |
| `singles-knockout-8` | 8 players, single elimination by seed (1v8, 4v5, 3v6, 2v7), best of 3 to 21 |

## Rule changes by config only

Each change below is made in the admin config editor (or a new preset), with no code change:

1. **Scoring: best of 3 games to 21.** Add `"bo3_21": { "bestOf": 3, "pointsToWin": 21, "winBy": 2, "cap": 30, "changeEndsAt": 11, "walkoverCountsPoints": true }` to `scoring` and set each match's `scoring` to `"bo3_21"`. The referee pad then plays three games, prompts a change of ends at 11, and the engine accepts 22–20 and refuses 21–20. (Covered by the e2e run: 21–15, 18–21, 22–20.)
2. **6 teams, groups and semi-finals.** Replace the `round_robin` stage with `{ "type": "groups", "groups": [{ "id": "a", "teams": ["t1","t2","t3"] }, { "id": "b", "teams": ["t4","t5","t6"] }] }`, and the placement stage with a `knockout` whose entrants are `{ "stage": "groups", "group": "a", "rank": 1 }`, B2, B1, A2 and `"thirdPlace": true` (preset `groups-6-semis`).
3. **A 5-match mixed tie.** Change the slots to `["M1","M2","W1","W2"]` and the tie format to MS, WS, MD, WD, XD with `"playDeadRubbers": false`, so a tie stops at 3 wins (also in `groups-6-semis`).

Once play has started the config is locked. An admin can still save with "Tạo lại lịch" (`regenerate: true`). Results whose ids still exist are kept, and the others are shown as orphans.

## Access

- **Admin:** the existing Google sign-in plus the `clc_admins` table (`src/platform/server/admin.ts`). Admins create tournaments, edit the config and teams, enter and correct results, give matches to referees, link the event, finish and delete.
- **Referee:** exactly one per match (`badminton_tour_referees`, migration 0010). An admin assigns it under **Trọng tài** in one of two ways, and the newer always replaces the older:
  - **QR code:** a single-use link `/ref?m=<match>&k=<token>`. The first device to open it types a name, no login. The server swaps the token for the device id in one UPDATE, so a second scan fails. The device keeps an HttpOnly cookie `bt_ref_<id>` (its id, HMAC-signed with `referee_secret`, 24 h); one device can hold several matches. Scans are limited to 10 per minute (per server instance).
  - **Email:** that Google account scores the match once signed in.
  - A new QR or email revokes the previous referee at once: their next event is refused with `not_referee` and their pad returns to "not your match".
  - A referee can start, score (+ / −), undo a retirement, give a walkover or record a retirement on **their own matches only**, but cannot enter a final score, correct a finished match or change the config.
- **Public:** the overview, `/screen` and `/bracket` need no login. The public view has no referee tokens, no secret and no actor emails.

## Realtime

- After every append the server broadcasts `{ v: head_seq }` on the private channel `badminton-tour:t:<id>`. The policy "badminton-tour receive" on `realtime.messages` lets any authenticated user (including the shared anonymous device session) receive on these topics; the data is public anyway.
- Each client then fetches `GET /api/badminton-tour/t/<slug>/view?v=<v>`. A response with `v` is cached by the CDN for a day, so many viewers cost one render per point.
- If Realtime can't connect (venue Wi-Fi, blocked WebSocket), the page polls `/version` every 3 s (`s-maxage=1`) and shows "Mất kết nối" while offline.
- Measured on a local Supabase: referee tap → TV card median 67 ms, max 101 ms; with Realtime blocked, about 3 s.
- When the tournament is finished, the server writes the podium to the linked event activity (`result`) and calls `revalidateTag('clc-hub')`.

## Assumptions

These are choices the poster didn't settle. Each one is config data and can be changed per tournament.

- **2 courts** ("Sân 1", "Sân 2"). The ties of a round go to the courts in order, and a court shows its next match when one ends.
- **Walkover** gives the winner 25–0 in each game, and those points count for point difference (`walkoverCountsPoints: true`).
- **Retirement:** the score so far stands and the opponent wins the match.
- **No change of ends** in a 25-point game (`changeEndsAt: null`).
- **1 point per tie won,** 0 for a loss. Draws can't happen with 3 matches.
- **Head-to-head only between exactly two level teams** (`two_only`, BWF). Three or more level teams go to match difference and the next criteria, and head-to-head applies again if two are still level.
- **All 3 matches are always played** (`playDeadRubbers: true`), and they all count for match and point difference.
- **Placement ties use the same 3-match format** as the round robin.
- **No substitutions:** lineups come from the slots. `lineup: { pick: "captain" }` and the `lineup_set` event exist for formats where the captain names the players.

## Milestones

| | Done when | Status |
|---|---|---|
| M1 Engine | all engine tests pass, no imports outside the engine | done (55 tests) |
| M2 Data | migration, store, access, API; local round trip (CAS, append-only, RLS) | done |
| M3 UI | the whole reference tournament can be played in the browser | done (e2e) |
| M4 Seed + link | `npm run seed:badminton`; podium written to the linked event | done |
| Later | attendee notes on the event ("Vô địch", "Trọng tài"), substitutions, offline scoring on the referee phone, PDF/PNG export, player stats across tournaments | open |
