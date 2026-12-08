<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## CLC multi-app repo

This repo hosts every app of the CLC ("Cái Lồng Câu") group: one Next.js deployment, one shared Supabase database. Before adding or changing an app, read "Repository layout" and "Conventions for a new app" in README.md. In short: the home page history (events, photos, members) lives in `src/hub/` with `clc_*` tables and the `clc-media` Storage bucket; app code lives in `src/apps/<id>/`, routes in `src/app/<id>/` and `src/app/api/<id>/`, DB objects are prefixed `<id_snake>_`, Realtime topics `<id>:`, shared code lives in `src/platform/` and never imports from an app, and apps never import from each other.

**Platform review.** `docs/review/` holds screenshots of every flow (hub, Ma Sói, Giải cầu lông) and is published as a review artifact. Any change that adds, removes or changes a screen updates it in the same PR: run `npm run review:capture` against LOCAL Supabase (add steps to `scripts/review/capture.mts` for new screens), check the shots, commit `docs/review/`, and republish the artifact. See `docs/review/README.md`.
