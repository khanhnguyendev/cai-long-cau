-- CLC (Cái Lồng Câu) — shared platform
-- One Supabase project serves every CLC app. Conventions (see README "Thêm app mới"):
--   * Tables, functions and policies of an app are prefixed with its id: werewolf_*, badminton_tour_*, …
--   * Realtime topics are prefixed with the app id: "werewolf:room:<id>", "badminton-tour:…".
--     Each app adds its own policy on realtime.messages limited to its own prefix.
--   * RLS is on for every table. Apps read/write through Next.js route handlers with the
--     service-role key; add anon/authenticated policies only for data that is truly public.
--   * Each app exposes <app>_expire() (security definer, returns int) if it needs cleanup;
--     the shared cron route /api/cron/expire calls them.
--   * Identity: Supabase Anonymous Auth, shared by all apps (same uid across apps on one device).

create extension if not exists pgcrypto;
