---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/events","src/app/admin","src/app/werewolf","src/platform/ui/ui.tsx"]
---

# CLC: whole web app redesign (round 2: Spaces)

Scope: every surface. Hub `/`, `/events/<slug>`, `/admin`, Ma Sói home/rejoin, GM phone, player phone, TV screen. Visitor mode: Operate.
Audience: the CLC friend group, in one room, phones in hand, TV on the wall; the hub as their scrapbook.
User feedback that triggered round 2: round 1 ("Quán Vỉa Hè": red signboard, condensed caps, plastic stools) felt old and cheap overall. Wanted: modern, premium; craft bar Linear / Apple / Arc (bar only, not the world).
Constraints: Vietnamese copy unchanged; functions unchanged; secret info never leaks via layout or colour; 44px targets; TV read at distance; reduced motion.

## Direction contract

THESIS: A sharp neutral shell where each app owns a living colour space, and opening an app carries you into that space. Refuses the old signboard/stool costume and the one-accent grey dashboard.

OWN-WORLD: Hub: cool grey page #eceef3, floating white window #fbfbfd (radius 26, hairline + soft long shadow), ink #0f1115, muted #6b7080. Spaces: Ma Sói = deep violet field (#3b2a8f → #1d1546) with a blurred #7b61ff light; Giải cầu lông = grass green (#d7f0c4 → #a6d98a, dark text #16330a). Ma Sói app itself lives inside its space: violet-black ground, #7b61ff primary. Type: Mona Sans, 800 display with tight tracking, 600 titles. Shapes: window 26, spaces 20, tiles 12–16, controls 12, pills full. Hairlines, layered soft shadows, glass only on the space's own button.

STORY: Open the hub, see the two app spaces, tap Ma Sói and the space expands into the app; scroll the group's history as calm rows with date tiles and photos; switch to Thành viên for the attendance ranking.

FIRST VIEWPORT: Phone: window with CLC wordmark left and Trang chủ / Thành viên segmented tabs right; big Ma Sói space (label, title, tagline, "Mở phòng →" glass pill); slim green Giải cầu lông space (Sắp có); "Hành trình của nhóm" heading; event rows (date tile, title, kind · people · photos, thumbnail). Primary action: the Ma Sói space.

SIGNATURE MOVE: App spaces: per-app colour fields with their own light, and a view-transition morph from the hub space into the app's header (space-<id>). Supporting: date tile and cover morph from the timeline row into the event page.

FORM: grounded candidate 3 of 3 in the safer re-roll (Spaces, chosen by the user from its HTML sketch .impeccable/mocks/decision/spaces.html). seed:88f86b317bef8643

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
