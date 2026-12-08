# Platform review (screenshots of every flow)

A browsable sheet of every main screen of the platform, in the order people go through them:

- **Hub**: home, event page, `/me`, event admin and the check-in QR screen.
- **Ma Sói**: a full 6-player game. It covers the lobby, dealing, night, dawn, the captain and lynch votes, and the end of the game, on the GM phone, the player phones and the shared TV.
- **Giải cầu lông**: a full tournament. It covers creating it, the admin tabs, referees (QR and email), scoring, the TV, the bracket and the podium.

Open `index.html` in a browser (it works from disk), or use the published copy:

**Review artifact:** https://claude.ai/artifact/8qCcUVShqcyqF9V5dPv8qw (private to the owner until shared; slug `3f6ad3d6-b87b-4295-ab5a-d45c1642be3a`).

Files:

| Path | What |
|---|---|
| `index.html` | the review page (reads `manifest.js`) |
| `manifest.json` | sections, groups, captions and shot files (written by the script) |
| `manifest.js` | the same data as a script, so the page also works from disk |
| `shots/*.jpg` | the screenshots: phones at 390×844 @2x, desktop at 1280×800, TV at 1920×1080, iPad (landscape) at 1180×820 |

## Keep it current

Every change that adds, removes or changes a screen should update the review in the same PR:

1. Start local Supabase and the app on port 3100 against it (README, "Badminton: local development"). **Never** point the script at production: the shots are committed to a public repo, so they must only ever hold demo data. The script refuses non-local Supabase URLs.
2. Run the capture. It drives real browsers through each flow and rewrites the shots and the manifest:

   ```sh
   BASE_URL=http://localhost:3100 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:<api port> \
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<local anon key> SUPABASE_SERVICE_ROLE_KEY=<local service key> \
   npm run review:capture -- [--only hub,werewolf,badminton]
   ```

   `--only` recaptures some sections and keeps the others as they are. The script prints page errors and console errors it sees: treat them as bugs.
3. New screen or flow? Add its steps to `scripts/review/capture.mts`. Each `group()` is a row and each `shot()` is a picture with its Vietnamese caption.
4. Look through the shots (open `index.html`), commit `docs/review/`, and republish the artifact from this folder (the same slug, so the link stays the same).

Fixtures: Ma Sói and the tournament (`review-demo`, recreated on each run) use made-up names. The hub shows whatever demo events the local database holds. Keep that data fake too.
