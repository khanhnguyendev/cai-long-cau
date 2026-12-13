import 'server-only';
import { z } from 'zod';
import { ROLE_ORDER } from '@/apps/werewolf/engine/roles';
import type { Action } from '@/apps/werewolf/engine/game';

const seat = z.number().int().min(0).max(10_000);
const seatOrNull = seat.nullable();
const role = z.enum(ROLE_ORDER as [string, ...string[]]);
const stepKey = z.enum([
  'identify', 'thief', 'wolf_hound', 'cupid', 'lovers', 'wild_child', 'actor', 'guard', 'seer', 'fox', 'sisters',
  'brothers', 'raven', 'wolves', 'cursed', 'big_bad_wolf', 'white_werewolf', 'witch', 'piper', 'charmed',
]);

// Step data: shape-checked here, semantics validated by the engine.
const stepData = z
  .object({
    identify: z.record(role, z.array(seat).max(20)).optional(),
    take: z.union([z.literal(0), z.literal(1), z.null()]).optional(),
    side: z.enum(['wolf', 'village']).optional(),
    lovers: z.tuple([seat, seat]).optional(),
    model: seat.optional(),
    card: role.optional(),
    target: seatOrNull.optional(),
    targets: z.array(seat).max(20).optional(),
    infect: z.boolean().optional(),
    heal: seatOrNull.optional(),
    poison: seatOrNull.optional(),
  })
  .strict();

const settingsPatch = z
  .object({
    nightMode: z.enum(['manual', 'auto']),
    dealMode: z.enum(['app', 'physical']),
    captainEnabled: z.boolean(),
    revealRolesOnDeath: z.boolean(),
    showWolfCount: z.boolean(),
    publicVote: z.boolean(),
    scriptLargeText: z.boolean(),
    guardWitchSameTarget: z.enum(['survives', 'dies']),
    tieRule: z.enum(['revote', 'scapegoat']),
    houseRuleDefense: z.boolean(),
    accusedMayVote: z.boolean(),
    deadSeeRoles: z.boolean(),
    autoShowRecaps: z.boolean(),
    wolvesWinOnParity: z.boolean(),
    introSeconds: z.number(),
    debateSeconds: z.number(),
    voteSeconds: z.number(),
    defenseSeconds: z.number(),
    nightStepSeconds: z.number(),
    speakingAuto: z.boolean(),
    littleGirlCaughtChance: z.number(),
    actorCards: z.array(role).max(3),
  })
  .partial()
  .strict();

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add_seat'), name: z.string().min(1).max(24) }),
  z.object({ type: z.literal('rename_seat'), seat, name: z.string().min(1).max(24) }),
  z.object({ type: z.literal('remove_seat'), seat }),
  z.object({ type: z.literal('set_locked'), locked: z.boolean() }),
  z.object({ type: z.literal('move_seat'), seat, dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ type: z.literal('set_deck'), deck: z.partialRecord(role, z.number().int().min(0).max(20)) }),
  z.object({ type: z.literal('update_settings'), patch: settingsPatch }),
  z.object({ type: z.literal('deal') }),
  z.object({ type: z.literal('restart') }),
  z.object({ type: z.literal('night_submit'), step: stepKey, data: stepData, ack: z.boolean().optional() }),
  z.object({ type: z.literal('night_act'), step: stepKey, data: stepData }),
  z.object({ type: z.literal('night_skip') }),
  z.object({ type: z.literal('wolf_vote'), target: seatOrNull }),
  z.object({ type: z.literal('peek') }),
  z.object({ type: z.literal('start_day') }),
  z.object({ type: z.literal('speak_start'), kind: z.enum(['intro', 'debate']), auto: z.boolean() }),
  z.object({ type: z.literal('speaker_timer') }),
  z.object({ type: z.literal('speaker_done') }),
  z.object({ type: z.literal('speaker_next'), seat: seatOrNull.optional() }),
  z.object({ type: z.literal('timer_pause') }),
  z.object({ type: z.literal('timer_resume') }),
  z.object({ type: z.literal('timer_add'), sec: z.number().int().min(1).max(120) }),
  z.object({ type: z.literal('vote_start'), kind: z.enum(['captain', 'lynch']) }),
  z.object({
    type: z.literal('vote_cast'),
    target: z.union([seat, z.literal('blank'), z.literal('live'), z.literal('die')]),
    seat: seat.optional(),
  }),
  z.object({ type: z.literal('vote_close') }),
  z.object({ type: z.literal('set_ready'), ready: z.boolean(), seat: seat.optional() }),
  z.object({ type: z.literal('defense_end') }),
  z.object({ type: z.literal('judge_signal') }),
  z.object({
    type: z.literal('pending_resolve'),
    id: z.string().max(40),
    target: seatOrNull.optional(),
    targets: z.array(seat).max(20).optional(),
    accept: z.boolean().optional(),
  }),
  z.object({ type: z.literal('start_night') }),
  z.object({ type: z.literal('gm_kill'), seat }),
  z.object({ type: z.literal('recap_set'), key: z.string().max(10), tv: z.boolean().optional(), players: z.boolean().optional() }),
]);

/** Actions a player device may send. Everything else is GM-only (also enforced in the engine). */
export const PLAYER_ACTIONS = new Set(['set_ready', 'night_act', 'wolf_vote', 'peek', 'vote_cast', 'judge_signal', 'pending_resolve', 'speaker_done']);

export function parseAction(body: unknown): Action {
  const r = actionSchema.safeParse(body);
  if (!r.success) throw new Error('Dữ liệu không hợp lệ.');
  return r.data as Action;
}
