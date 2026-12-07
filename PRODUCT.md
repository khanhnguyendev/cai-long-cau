# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A private friend group, CLC ("Cái Lồng Câu"). They use the apps together in one room: everyone has a phone in hand, a TV or iPad on the wall shows shared game state, and one person runs the game (quản trò). Between meetups, the home page is the group's shared scrapbook of past events, photos and who came.

## Product Purpose

One home for the group's in-person games and its memory. Apps make a game night run smoothly without paper cards or a rules book; the hub keeps every event, trip and tournament with photos and attendance so the group can look back.

Success: a game starts in a minute from a QR scan, nobody leaks secret information by accident, and people open the home page just to look at old nights.

## Positioning

Built by and for one group: the history is theirs (their events, their photos, their attendance ranking), and the games are tuned for playing face to face, with phones as private cards and a TV as the table.

## Operating Context

- Ma Sói (Werewolf): three surfaces in one room. Player phone (private role, night actions, voting, dead chat), GM phone (full control and script), shared screen (TV/iPad, public info only, read from across a room, often in a dim room at night).
- Hub `/`: app shortcuts, "Hành trình của nhóm" event timeline grouped by year with type filter, "Lịch sử tham dự" attendance ranking. `/events/<slug>`: recap, time, map link, photo gallery with full-screen viewer, attendee list with notes.
- Admin `/admin`: passcode login, create/edit events, upload/reorder/caption photos, pick cover, tick attendees, manage members, display toggles.
- Phones are the primary device. The TV is a landscape, far-viewing surface.

## Capabilities and Constraints

- Next.js 16 App Router on Vercel, Supabase (Postgres, Realtime, Storage, Anonymous Auth), Tailwind v4, lucide-react icons.
- Vietnamese UI throughout; fonts must cover Vietnamese diacritics.
- Mobile-first; safe-area insets respected; TV surface is read-only.
- Multi-app repo: shared UI lives in `src/platform/ui`, apps never import from each other. More apps will come (next: Giải cầu lông, badminton tournament scoring).
- Secret information (roles, night actions) must never be visible on the wrong surface; UI must not leak it through layout, timing or color either.

## Brand Commitments

- Name: CLC · Cái Lồng Câu. Tagline in use: "chơi cùng nhau, nhớ cùng nhau".
- Shared CLC identity with a per-app mood: one frame (type, layout, components) across the hub and apps, each app with its own atmosphere. Ma Sói stays nocturnal.

## Evidence on Hand

- Real content comes from Supabase (events, photos, members); no seeded sample content in the repo.
- No logo asset exists beyond the name. No testimonials or external claims; none should be invented.

## Product Principles

1. The room comes first: the UI supports talking and playing face to face, never competes with it.
2. Secrets stay secret: every surface shows only what its holder may see.
3. One glance is enough: big targets on phones, big text on the TV, the current step always obvious.
4. The history belongs to the group: their photos and names are the content, the frame stays out of the way.

## Accessibility & Inclusion

Usable in dim rooms and at a distance (TV). Touch targets at least 44 px. Respect reduced motion.
