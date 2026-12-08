/**
 * Seed a badminton tournament from a preset (no hand-written SQL), like an admin creating it.
 *
 *   npm run seed:badminton -- --preset cai-long-cau-2026 --slug cai-long-cau-2026 [--pin 2468]
 *        [--roster scripts/badminton-tour/rosters/cai-long-cau-2026.local.json] [--allow-remote]
 *
 * The repo is public, so presets carry placeholder players. A roster file (git-ignored
 * *.local.json, see the .example.json next to it) puts the real team names, players and
 * referees in. By default the roster <preset>.local.json is used when it exists.
 *
 * Refuses to write anywhere but a local Supabase (127.0.0.1 / localhost) unless --allow-remote:
 * .env.local points at production.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseConfig } from '../../src/apps/badminton-tour/engine/config.ts';
import { PRESETS, presetConfig } from '../../src/apps/badminton-tour/engine/presets.ts';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name: string) => args.includes(`--${name}`);

const presetId = opt('preset') ?? 'cai-long-cau-2026';
const slug = opt('slug') ?? presetId;
const pin = opt('pin');
const rosterPath = opt('roster') ?? `scripts/badminton-tour/rosters/${presetId}.local.json`;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);
if (!local && !flag('allow-remote')) {
  console.error(`Refusing to seed ${url}: not a local Supabase. Pass --allow-remote if you really mean it.`);
  process.exit(1);
}

const config = presetConfig(presetId);
if (!config) throw new Error(`Unknown preset "${presetId}". Presets: ${PRESETS.map((p) => p.id).join(', ')}`);

interface Roster {
  teams?: { id: string; name?: string; players?: Record<string, string> }[];
  referees?: string[];
}
if (existsSync(rosterPath)) {
  const roster = JSON.parse(readFileSync(rosterPath, 'utf8')) as Roster;
  for (const r of roster.teams ?? []) {
    const team = config.teams.find((t) => t.id === r.id);
    if (!team) throw new Error(`Roster team "${r.id}" is not in the preset`);
    if (r.name) team.name = r.name;
    if (r.players) team.players = { ...team.players, ...r.players };
  }
  if (roster.referees) config.meta.referees = roster.referees;
  console.log(`Roster: ${rosterPath}`);
} else if (opt('roster')) {
  throw new Error(`Roster file not found: ${rosterPath}`);
}

const parsed = parseConfig(config, 'en');
if (!parsed.ok) {
  console.error('Invalid config:');
  for (const i of parsed.issues) console.error(`  ${i.path}: ${i.message}`);
  process.exit(1);
}

function hashPin(p: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(p, salt, 32).toString('hex')}`;
}

const db = createClient(url, service, { auth: { persistSession: false } });
const { data: row, error } = await db
  .from('badminton_tour_tournaments')
  .insert({ slug, title: parsed.config.meta.name, created_by: 'seed', referee_pin_hash: pin ? hashPin(pin) : null })
  .select('id')
  .single();
if (error) throw new Error(`insert: ${error.message}`);
const { data: seq, error: e2 } = await db.rpc('badminton_tour_append', {
  p_tournament: row.id,
  p_expected: 0,
  p_type: 'config_set',
  p_payload: { type: 'config_set', config },
  p_actor: 'seed',
  p_status: 'setup',
  p_title: parsed.config.meta.name,
});
if (e2 || seq !== 1) throw new Error(`append: ${e2?.message ?? 'conflict'}`);
console.log(`Seeded "${parsed.config.meta.name}" → /badminton-tour/t/${slug}${pin ? ' (referee PIN set)' : ''}`);
