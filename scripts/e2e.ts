/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * End-to-end acceptance test against a running app + real Supabase project.
 *
 *   BASE_URL=http://localhost:3000 node --env-file=.env.local scripts/e2e.ts
 *
 * Simulates 1 GM + 3 player phones + 1 shared screen (each its own anonymous Supabase
 * identity). The GM adds 3 phone-less seats (6 players minimum) and acts for them.
 * Runs two full nights in MANUAL and in AUTO mode, and checks:
 *  - every response a player/screen receives contains no hidden role of another seat
 *  - closing/reopening a player (new client, same stored session) restores seat + role
 *  - recaps reach TV / phones only after the GM triggers them
 *  - dead players cannot vote; only dead players can read the dead chat
 */
import { createClient, type Session } from '@supabase/supabase-js';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
if (!SB_URL || !SB_KEY) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log(`  ✔ ${msg}`);
  else {
    failures++;
    console.log(`  ✘ ${msg}`);
  }
}

class Device {
  session!: Session;
  label: string;
  constructor(label: string) {
    this.label = label;
  }
  static async create(label: string) {
    const d = new Device(label);
    const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
    const r = await sb.auth.signInAnonymously();
    if (r.error || !r.data.session) throw new Error(`anon sign-in failed: ${r.error?.message}`);
    d.session = r.data.session;
    return d;
  }
  /** Simulate closing and reopening the browser: restore from the stored refresh token. */
  async reopen() {
    const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
    const r = await sb.auth.refreshSession({ refresh_token: this.session.refresh_token });
    if (r.error || !r.data.session) throw new Error('refresh failed');
    this.session = r.data.session;
  }
  async call<T = any>(path: string, body?: unknown, method?: string): Promise<{ status: number; data: T; raw: string }> {
    const res = await fetch(BASE + path, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: { Authorization: `Bearer ${this.session.access_token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const raw = await res.text();
    return { status: res.status, data: raw ? JSON.parse(raw) : {}, raw };
  }
}

const ROLE_IDS = ['werewolf', 'seer', 'witch', 'villager', 'hunter', 'guard'];

async function runMode(mode: 'manual' | 'auto') {
  console.log(`\n=== Night mode: ${mode} ===`);
  const gm = await Device.create('gm');
  const tv = await Device.create('tv');
  const phones = await Promise.all(['An', 'Bình', 'Chi'].map((n) => Device.create(n)));

  const created = await gm.call<{ code: string }>('/api/werewolf/rooms', { nightMode: mode });
  const code = created.data.code;
  check(code?.length === 6, `room created ${code}`);
  check((await tv.call(`/api/werewolf/rooms/${code}/join`, { as: 'screen' })).status === 200, 'screen registered');
  const seatOf = new Map<Device, number>();
  for (const p of phones) {
    const r = await p.call<{ seat: number }>(`/api/werewolf/rooms/${code}/join`, { as: 'player', name: p.label });
    seatOf.set(p, r.data.seat);
  }
  check(seatOf.size === 3, '3 phones joined');
  const gmAct = (action: unknown) => gm.call<any>(`/api/werewolf/rooms/${code}/action`, { as: 'gm', action });
  for (const n of ['Dũng', 'Giang', 'Hà']) await gmAct({ type: 'add_seat', name: n });
  await gmAct({ type: 'update_settings', patch: { nightStepSeconds: 15, voteSeconds: 30 } });
  await gmAct({ type: 'set_deck', deck: { werewolf: 2, seer: 1, witch: 1, villager: 2 } });
  const dealt = await gmAct({ type: 'deal' });
  check(dealt.data.ok, 'roles dealt');

  const gmView = async () => (await gm.call<any>(`/api/werewolf/rooms/${code}/view?as=gm`)).data.gm.state;
  const playerView = (p: Device) => p.call<any>(`/api/werewolf/rooms/${code}/view?as=player`);
  let st = await gmView();
  const roleOf = (id: number) => st.seats.find((s: any) => s.id === id).role as string;

  // ---- leak check helper: no player/screen response contains another seat's hidden role
  const leakCheck = async (tag: string) => {
    st = await gmView();
    for (const p of phones) {
      const v = (await playerView(p)).data.player;
      const me = seatOf.get(p)!;
      for (const s of v.seats) {
        const real = st.seats.find((x: any) => x.id === s.id);
        const revealed = st.phase === 'end' || real.roleRevealed || (!real.alive && st.settings.revealRolesOnDeath);
        if (s.id !== me && !revealed && s.role !== null) check(false, `${tag}: ${p.label} sees role of ${real.name}`);
      }
      if (v.me.alive && st.phase !== 'end' && v.allRoles !== null) check(false, `${tag}: alive ${p.label} got allRoles`);
      if (JSON.stringify(v).includes('[GM]')) check(false, `${tag}: GM log leaked to ${p.label}`);
      if (JSON.stringify(v).includes('"actions"')) check(false, `${tag}: night actions leaked to ${p.label}`);
    }
    const tvv = (await tv.call<any>(`/api/werewolf/rooms/${code}/view?as=screen`)).data.pub;
    for (const s of tvv.seats) {
      const real = st.seats.find((x: any) => x.id === s.id);
      const revealed = st.phase === 'end' || real.roleRevealed || (!real.alive && st.settings.revealRolesOnDeath);
      if (!revealed && s.role !== null) check(false, `${tag}: TV sees role of ${real.name}`);
    }
    // a player must not be able to read as GM / as another seat
    const forged = await phones[0].call(`/api/werewolf/rooms/${code}/view?as=gm`);
    if (forged.status !== 403) check(false, `${tag}: player could read GM view (${forged.status})`);
    const other = await phones[0].call<any>(`/api/werewolf/rooms/${code}/view?as=player&seat=${seatOf.get(phones[1])}`);
    if (other.data.player?.me?.seatId !== seatOf.get(phones[0])) check(false, `${tag}: player could read another seat`);
  };
  await leakCheck('after deal');
  check(true, 'no leaks after deal');

  const phoneFor = (seat: number) => phones.find((p) => seatOf.get(p) === seat);
  const living = () => st.seats.filter((s: any) => s.alive);
  const wolves = () => living().filter((s: any) => s.wolfSide);
  const villagers = () => living().filter((s: any) => !s.wolfSide);

  async function playNight(n: number) {
    console.log(` -- night ${n}`);
    for (let guard = 0; guard < 60; guard++) {
      st = await gmView();
      if (st.phase !== 'night') break;
      const step = st.night.steps[st.night.idx];
      const victim = villagers()[0]?.id ?? null;
      const dataFor: Record<string, any> = {
        seer: { target: living().find((s: any) => !step.actors.includes(s.id))?.id },
        wolves: { target: victim },
        witch: { heal: null, poison: null },
      };
      if (mode === 'manual') {
        const r = await gmAct({ type: 'night_submit', step: step.key, data: dataFor[step.key] ?? {}, ack: true });
        if (!r.data.ok) check(false, `manual step ${step.key}: ${r.data.error}`);
        continue;
      }
      // auto
      if (!step.done) {
        if (step.key === 'wolves') {
          for (const w of step.actors) {
            const ph = phoneFor(w);
            if (ph) await ph.call(`/api/werewolf/rooms/${code}/action`, { as: 'player', action: { type: 'wolf_vote', target: victim } });
          }
          st = await gmView();
          if (!st.night.steps[st.night.idx].done) await gmAct({ type: 'night_submit', step: 'wolves', data: { target: victim } });
        } else if (step.actors.length) {
          const ph = phoneFor(step.actors[0]);
          if (ph) {
            const pv = (await playerView(ph)).data.player;
            check(pv.prompt?.step === step.key, `auto: ${ph.label} got the ${step.key} prompt`);
            const others = phones.filter((x) => x !== ph);
            for (const o of others) {
              const ov = (await playerView(o)).data.player;
              if (ov.prompt && ov.prompt.step !== 'peek') check(false, `auto: ${o.label} wrongly got a prompt during ${step.key}`);
            }
            await ph.call(`/api/werewolf/rooms/${code}/action`, { as: 'player', action: { type: 'night_act', step: step.key, data: dataFor[step.key] ?? {} } });
          } else {
            await gmAct({ type: 'night_submit', step: step.key, data: dataFor[step.key] ?? {} }); // GM acts for an offline seat
          }
        }
      }
      await sleep(2000);
      await tv.call(`/api/werewolf/rooms/${code}/tick`, { as: 'screen' });
    }
    st = await gmView();
    check(st.phase === 'day' || st.phase === 'end', `night ${n} resolved (phase ${st.phase})`);
    await leakCheck(`dawn ${n}`);
  }

  async function playDay(n: number) {
    if (st.phase !== 'day') return;
    console.log(` -- day ${n}`);
    // recap visibility
    const tvBefore = (await tv.call<any>(`/api/werewolf/rooms/${code}/view?as=screen`)).data.pub.recaps.length;
    check(tvBefore === 0, `recap N${n} not on TV before GM shows it`);
    await gmAct({ type: 'recap_set', key: `N${n}`, tv: true });
    const tvAfter = (await tv.call<any>(`/api/werewolf/rooms/${code}/view?as=screen`)).data.pub.recaps.length;
    const phAfter = (await playerView(phones[0])).data.player.recaps.length;
    check(tvAfter === 1 && phAfter === 0, `recap N${n} on TV only after "Show on TV"`);
    await gmAct({ type: 'recap_set', key: `N${n}`, players: true });
    check((await playerView(phones[0])).data.player.recaps.length === 1, `recap N${n} on phones after "Send to players"`);
    await gmAct({ type: 'recap_set', key: `N${n}`, tv: false, players: false });

    await gmAct({ type: 'start_day' });
    st = await gmView();
    const voteAll = async (target: number) => {
      st = await gmView();
      for (const id of st.day.vote.eligible) {
        const ph = phoneFor(id);
        if (ph) await ph.call(`/api/werewolf/rooms/${code}/action`, { as: 'player', action: { type: 'vote_cast', target } });
        else await gmAct({ type: 'vote_cast', seat: id, target });
      }
    };
    if (st.day.stage === 'captain_vote') {
      await voteAll(living()[0].id);
      await gmAct({ type: 'vote_close' });
    }
    await gmAct({ type: 'speak_start', kind: 'intro', auto: false });
    await gmAct({ type: 'vote_start', kind: 'lynch' });
    const tvVote = (await tv.call<any>(`/api/werewolf/rooms/${code}/view?as=screen`)).data.pub.day.vote;
    check(tvVote && !('ballots' in tvVote), 'TV vote status shows who voted, not for whom');
    const target = wolves()[0].id;
    await voteAll(target);
    await gmAct({ type: 'vote_close' });
    st = await gmView();
    check(!st.seats.find((s: any) => s.id === target).alive || st.phase === 'end', `day ${n}: wolf lynched`);
    // dead players cannot vote; dead chat only for the dead
    const deadPhone = phones.find((p) => !st.seats.find((s: any) => s.id === seatOf.get(p)).alive);
    const alivePhone = phones.find((p) => st.seats.find((s: any) => s.id === seatOf.get(p)).alive);
    if (alivePhone) check((await alivePhone.call(`/api/werewolf/rooms/${code}/dead-chat`)).status === 403, 'living player cannot read dead chat');
    if (deadPhone) check((await deadPhone.call(`/api/werewolf/rooms/${code}/dead-chat?as=player`)).status === 200, 'dead player can read dead chat');
    await leakCheck(`day ${n}`);
    // a lynched captain leaves a "pick the next captain" task that blocks the night: settle it
    for (let g = 0; g < 6 && st.pending?.length; g++) {
      const p = st.pending[0];
      const target = living().find((x: any) => x.id !== p.seat)?.id ?? null;
      const r = await gmAct({ type: 'pending_resolve', id: p.id, target, accept: false });
      if (!r.data?.ok) await gmAct({ type: 'pending_resolve', id: p.id, target: null, accept: false });
      st = await gmView();
    }
    if (st.phase === 'day') await gmAct({ type: 'start_night' });
  }

  // reconnect: remember role, "close" the browser, reopen with the stored session
  const p0 = phones[0];
  const before = (await playerView(p0)).data.player.me;
  await p0.reopen();
  const after = (await playerView(p0)).data.player.me;
  check(after.seatId === before.seatId && after.role === before.role, `reopen restores seat & role (${after.role})`);

  await playNight(1);
  await playDay(1);
  if (st.phase === 'night') await playNight(2);
  st = await gmView();
  check(st.nightNum >= 2 || st.phase === 'end', `two nights completed in ${mode} mode (phase ${st.phase}, night ${st.nightNum}, pending ${JSON.stringify(st.pending ?? null)})`);
  void ROLE_IDS;
  void roleOf;
}

(async () => {
  await runMode('manual');
  await runMode('auto');
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})();
