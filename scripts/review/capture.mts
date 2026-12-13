/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Captures the platform review (docs/review): every main screen of the hub, Ma Sói and the
 * badminton tournament app, driven through real flows in a browser. Run it after any UI change
 * and republish the review artifact (see docs/review/README.md).
 *
 *   BASE_URL=http://localhost:3100 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:<port> \
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… \
 *   node scripts/review/capture.mts [--only hub,werewolf,badminton]
 *
 * LOCAL Supabase only (the repo is public: shots must hold demo data, never real people).
 * Ma Sói and the tournament use their own fixtures with made-up names; the hub shows whatever
 * demo events the local database holds. Creates a password admin user in the local auth.
 */
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!SB_URL || !ANON || !SERVICE) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(SB_URL)) throw new Error('Local Supabase only: the review is committed to a public repo.');

const OUT = 'docs/review';
const SHOTS = `${OUT}/shots`;
const ALL = ['hub', 'werewolf', 'badminton'] as const;
type SectionId = (typeof ALL)[number];
const onlyArg = (() => {
  const i = process.argv.indexOf('--only');
  return i > 0 ? (process.argv[i + 1].split(',') as SectionId[]) : [...ALL];
})();

type Kind = 'phone' | 'tv' | 'desktop' | 'tablet';
interface Shot {
  file: string;
  caption: string;
  kind: Kind;
}
interface Group {
  title: string;
  note: string;
  shots: Shot[];
}
interface Section {
  id: SectionId;
  title: string;
  intro: string;
  groups: Group[];
}

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'vi-VN' };
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'vi-VN' };
const TV = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'vi-VN' };
/** iPad Air in landscape, the other common "shared screen". */
const TABLET = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'vi-VN' };
const KIND_OF = new WeakMap<BrowserContext, Kind>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser: Browser = await chromium.launch();

async function ctx(kind: Kind, cookies: { name: string; value: string }[] = []): Promise<BrowserContext> {
  const c = await browser.newContext(kind === 'phone' ? PHONE : kind === 'tv' ? TV : kind === 'tablet' ? TABLET : DESKTOP);
  if (cookies.length) await c.addCookies(cookies.map((k) => ({ ...k, url: BASE })));
  // Hide the Next.js dev indicator; report page errors (they also show as "Issues" in dev).
  // Count the notes the page starts playing (the speaking-turn chime), so the run can check it sounds.
  await c.addInitScript(() => {
    const w = window as unknown as { __clcNotes: number };
    w.__clcNotes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a: Parameters<typeof start>) {
      w.__clcNotes++;
      return start.apply(this, a);
    };
  });
  await c.addInitScript(() => {
    const css = 'nextjs-portal{display:none!important}';
    const add = () => document.head?.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  });
  c.on('page', (p) => {
    p.on('pageerror', (e) => console.log(`  ⚠ page error on ${p.url()}: ${e.message}`));
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(`  ⚠ ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')} (on ${p.url().replace(BASE, '')})`);
    });
    p.on('console', async (m) => {
      if (m.type() !== 'error') return;
      // React logs format strings ("same key, `%s`"): fill them in from the arguments.
      const args = await Promise.all(m.args().map((a) => a.jsonValue().catch(() => '?')));
      let text = typeof args[0] === 'string' ? args[0] : m.text();
      for (const a of args.slice(1)) text = text.replace(/%[sdo]/, typeof a === 'string' ? a : JSON.stringify(a));
      console.log(`  ⚠ console error on ${p.url()}: ${text.slice(0, 240)}`);
    });
  });
  KIND_OF.set(c, kind);
  return c;
}

/** Wait for the page to settle (data loaded, entrance animations done). */
async function settle(p: Page, ms = 900) {
  await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await sleep(ms);
}

let current: Group;
let counter = 0;
let sectionId: SectionId;
function group(sec: Section, title: string, note: string) {
  current = { title, note, shots: [] };
  sec.groups.push(current);
}
async function shot(p: Page, slug: string, caption: string, opts: { full?: boolean; wait?: number } = {}) {
  await settle(p, opts.wait ?? 900);
  const file = `${sectionId}-${String(++counter).padStart(2, '0')}-${slug}.jpg`;
  await p.screenshot({ path: `${SHOTS}/${file}`, type: 'jpeg', quality: 80, fullPage: !!opts.full });
  current.shots.push({ file, caption, kind: KIND_OF.get(p.context()) ?? 'phone' });
  console.log(`  📸 ${file}`);
}

// ---------------------------------------------------------------- local admin session
const service = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
async function adminCookie() {
  const email = 'review-admin@example.test';
  const password = 'rv-' + Math.random().toString(36).slice(2) + 'Aa1!';
  const users = (await service.auth.admin.listUsers({ perPage: 1000 })).data.users;
  const existing = users.find((u) => u.email === email);
  if (existing) await service.auth.admin.updateUserById(existing.id, { password, user_metadata: { full_name: 'Quản trị thử' } });
  else await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Quản trị thử' } });
  await service.from('clc_admins').upsert({ email }, { onConflict: 'email' });
  const { data, error } = await createClient(SB_URL, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error('admin sign-in failed');
  const ref = new URL(SB_URL).hostname.split('.')[0];
  return { name: `sb-${ref}-auth-token`, value: 'base64-' + Buffer.from(JSON.stringify(data.session)).toString('base64url') };
}

// ================================================================ hub
async function hub(admin: { name: string; value: string }): Promise<Section> {
  const sec: Section = { id: 'hub', title: 'CLC hub', intro: "The group's home: the apps, event history, photos and members, plus event administration. Shown with local demo events.", groups: [] };
  const { data: ev } = await service.from('clc_events').select('id,slug').order('starts_at', { ascending: false }).limit(1).maybeSingle();

  group(sec, 'Home', 'App cards (Werewolf in violet, Badminton in green), then the event history.');
  const d = await (await ctx('desktop')).newPage();
  await d.goto(BASE + '/');
  await shot(d, 'home-desktop', 'Home, desktop');
  const ph = await (await ctx('phone')).newPage();
  await ph.goto(BASE + '/');
  await shot(ph, 'home-phone', 'Home, phone');
  await shot(ph, 'home-phone-full', 'Home, full page', { full: true, wait: 300 });

  if (ev) {
    group(sec, 'Event page', 'A single event: details, attendees, photos and linked activities.');
    await ph.goto(`${BASE}/events/${ev.slug}`);
    await shot(ph, 'event', 'Event page');
    await shot(ph, 'event-full', 'Event page, full page', { full: true, wait: 300 });
  }

  group(sec, 'Account', 'The personal page before signing in.');
  await ph.goto(BASE + '/me');
  await shot(ph, 'me', '/me, signed out');

  group(sec, 'Event admin', 'Admins only: Google sign-in with an account on the admin list.');
  const ad = await (await ctx('desktop', [admin])).newPage();
  await ad.goto(BASE + '/admin');
  await shot(ad, 'admin', 'Admin: event list');
  if (ev) {
    await ad.goto(`${BASE}/admin/events/${ev.id}`);
    await shot(ad, 'admin-event', 'Admin: editing an event', { full: true });
    const tv = await (await ctx('tv', [admin])).newPage();
    await tv.goto(`${BASE}/admin/events/${ev.id}/checkin`);
    await shot(tv, 'checkin', 'On-site check-in QR screen');
  }
  return sec;
}

// ================================================================ Ma Sói
async function tokenOf(p: Page): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const t = await p.evaluate(() => {
      const raw = localStorage.getItem('clc-auth');
      return raw ? (JSON.parse(raw).access_token as string) : null;
    });
    if (t) return t;
    await sleep(100);
  }
  throw new Error('no session in page');
}

async function werewolf(admin: { name: string; value: string }): Promise<Section> {
  const sec: Section = { id: 'werewolf', title: 'Werewolf (Ma Sói)', intro: "A 6-player game: the game master, 3 player phones, 3 phone-less seats run by the GM, and the shared TV. Manual nights: the GM enters each role's action.", groups: [] };

  group(sec, 'Create a room', 'The Werewolf landing page, creating a room, the GM lobby and the shared screen showing the join QR.');
  const visitor = await (await ctx('phone')).newPage();
  await visitor.goto(BASE + '/werewolf');
  await visitor.getByRole('button', { name: 'Đăng nhập bằng Google' }).waitFor();
  await shot(visitor, 'home-full', 'Werewolf landing page, signed out: joining is open, creating a room or a demo asks for Google', { full: true });
  await visitor.context().close();
  // Any Google account can create a room (the local review admin stands in for one).
  const gm = await (await ctx('phone', [admin])).newPage();
  await gm.goto(BASE + '/werewolf');
  await gm.getByRole('button', { name: /Tạo phòng mới/ }).and(gm.locator(':enabled')).waitFor();
  await shot(gm, 'home-signed-in-full', 'Signed in with Google: create a room or try the demo', { full: true });
  await gm.getByRole('button', { name: /Tạo phòng mới/ }).click();
  await gm.waitForURL(/\/werewolf\/r\/[A-Z0-9]{6}\/gm/);
  const code = gm.url().match(/\/r\/([A-Z0-9]{6})\//)![1];
  const tv = await (await ctx('tv')).newPage();
  await tv.goto(`${BASE}/werewolf/r/${code}/screen`);
  await shot(tv, 'tv-lobby', 'Shared screen: room code and QR', { wait: 1500 });
  // The shared screen also opened on a phone and on an iPad: same page, laid out for the device.
  const tvPhone = await (await ctx('phone')).newPage();
  await tvPhone.goto(`${BASE}/werewolf/r/${code}/screen`);
  const tvPad = await (await ctx('tablet')).newPage();
  await tvPad.goto(`${BASE}/werewolf/r/${code}/screen`);

  const names = ['An', 'Bình', 'Chi'];
  const players: { name: string; page: Page; token: string }[] = [];
  for (const [i, name] of names.entries()) {
    const p = await (await ctx('phone')).newPage();
    await p.goto(`${BASE}/werewolf/r/${code}/play`);
    await p.waitForSelector('#name');
    if (i === 0) await shot(p, 'join', 'Player joins: enter a name');
    await p.fill('#name', name);
    await p.locator('button[type=submit]').click();
    await p.waitForSelector('#name', { state: 'detached' });
    players.push({ name, page: p, token: await tokenOf(p) });
  }
  const gmToken = await tokenOf(gm);
  const call = async (token: string, path: string, body?: unknown) => {
    const r = await fetch(BASE + path, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return r.json() as Promise<any>;
  };
  const gmAct = async (action: any) => {
    for (let i = 0; i < 5; i++) {
      const r = await call(gmToken, `/api/werewolf/rooms/${code}/action`, { as: 'gm', action });
      if (r.ok) return r;
      if (i === 4 || !/conflict|version/i.test(String(r.error))) {
        console.log(`  ! ${action.type}: ${r.error}`);
        return r;
      }
      await sleep(200);
    }
  };
  for (const n of ['Dũng', 'Giang', 'Hà']) await gmAct({ type: 'add_seat', name: n });
  await gmAct({ type: 'set_deck', deck: { werewolf: 2, seer: 1, witch: 1, villager: 2 } });
  await shot(players[0].page, 'player-lobby', 'Player in the lobby');
  await shot(gm, 'gm-lobby', 'GM: lobby, deck and settings');
  await shot(tv, 'tv-lobby-full', 'Shared screen with a full table', { wait: 1200 });
  await shot(tvPhone, 'screen-phone-lobby', 'Shared screen on a phone: lobby', { full: true });
  await shot(tvPad, 'screen-ipad-lobby', 'Shared screen on an iPad: lobby');

  group(sec, 'Keeping strangers out', 'The room is listed on the homepage, so the GM can remove a stranger for good and lock the room once everyone is in.');
  const joinAs = async (name: string) => {
    const p = await (await ctx('phone')).newPage();
    await p.goto(`${BASE}/werewolf/r/${code}/play`);
    await p.waitForSelector('#name');
    await p.fill('#name', name);
    await p.locator('button[type=submit]').click();
    return p;
  };
  const stranger = await joinAs('Khách lạ');
  await stranger.waitForSelector('#name', { state: 'detached' });
  const strangerSeat = (await call(gmToken, `/api/werewolf/rooms/${code}/view?as=gm`)).gm.state.seats.find((x: any) => x.name === 'Khách lạ').id;
  await shot(gm, 'gm-lobby-stranger', 'A stranger joined from the homepage list: the GM removes them', { wait: 1000 });
  await gmAct({ type: 'remove_seat', seat: strangerSeat });
  await stranger.reload();
  await stranger.waitForSelector('#name');
  await stranger.fill('#name', 'Tên khác');
  await stranger.locator('button[type=submit]').click();
  await stranger.getByText('mời bạn ra khỏi phòng').waitFor();
  await shot(stranger, 'join-kicked', 'The removed phone cannot come back, not even under another name');
  await gmAct({ type: 'set_locked', locked: true });
  await shot(gm, 'gm-lobby-locked', 'GM: "Khóa phòng" on, no new players and the room leaves the homepage', { wait: 1000 });
  await shot(tv, 'tv-lobby-locked', 'Shared screen: the room is locked', { wait: 1200 });
  const late = await joinAs('Người đến muộn');
  await late.getByText('đã khóa phòng').waitFor();
  await shot(late, 'join-locked', 'Someone scanning the QR after the room was locked');
  await stranger.context().close();
  await late.context().close();

  group(sec, 'Deal and night', 'Each phone sees only its own role. The GM calls the roles one by one.');
  const dealt = await gmAct({ type: 'deal' });
  if (!dealt.ok) throw new Error('deal failed: ' + JSON.stringify(dealt));
  const gmView = async () => (await call(gmToken, `/api/werewolf/rooms/${code}/view?as=gm`)).gm.state;
  let st = await gmView();
  const seatId = (name: string) => st.seats.find((s: any) => s.name === name).id as number;
  const tokenFor = (id: number) => players.find((p) => seatId(p.name) === id)?.token ?? null;
  await shot(players[0].page, 'night-phone', 'Player phone at night', { wait: 1500 });
  for (const [i, pl] of players.slice(0, 2).entries()) {
    await pl.page.getByRole('tab', { name: 'Vai' }).or(pl.page.getByRole('button', { name: 'Vai', exact: true })).first().click();
    if (i === 0) await shot(pl.page, 'role-hidden', 'Role tab: card face down, press and hold to reveal', { wait: 1000 });
    // press and hold the card while the shot is taken
    const box = (await pl.page.getByText('Nhấn giữ để xem').boundingBox())!;
    await pl.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await pl.page.mouse.down();
    await shot(pl.page, `role-${i + 1}`, i === 0 ? 'Holding: your own role' : "Another player's role", { wait: 900 });
    await pl.page.mouse.up();
    await pl.page.getByRole('tab', { name: 'Ván' }).or(pl.page.getByRole('button', { name: 'Ván', exact: true })).first().click();
  }
  // Phones whose page is not on screen (another app, screen locked) tell presence so: the GM sees it.
  const setAway = (p: Page, away: boolean) =>
    p.evaluate((a) => {
      Object.defineProperty(document, 'visibilityState', { value: a ? 'hidden' : 'visible', configurable: true });
      Object.defineProperty(document, 'hidden', { value: a, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, away);
  for (const pl of players) await setAway(pl.page, true);
  await gm.getByRole('button', { name: 'Người chơi', exact: true }).or(gm.getByRole('tab', { name: 'Người chơi' })).first().click();
  await shot(gm, 'gm-players-away', 'GM, Players tab: phones in another app, and players with no phone at all', { wait: 1500 });
  await gm.getByRole('button', { name: 'Điều khiển', exact: true }).or(gm.getByRole('tab', { name: 'Điều khiển' })).first().click();
  for (const pl of players) await setAway(pl.page, false);
  await shot(gm, 'gm-night', 'GM: first step of the night', { full: true });
  await shot(tv, 'tv-night', 'Shared screen at night');
  await shot(tvPhone, 'screen-phone-night', 'Shared screen on a phone at night');

  const living = () => st.seats.filter((s: any) => s.alive);
  async function night() {
    for (let g = 0; g < 40; g++) {
      st = await gmView();
      if (st.phase !== 'night') return;
      const step = st.night.steps[st.night.idx];
      const villager = living().find((s: any) => !s.wolfSide)?.id ?? null;
      const data: Record<string, any> = {
        seer: { target: living().find((s: any) => !step.actors.includes(s.id))?.id },
        wolves: { target: villager },
        witch: { heal: null, poison: null },
      };
      await gmAct({ type: 'night_submit', step: step.key, data: data[step.key] ?? {}, ack: true });
    }
  }
  /** Answer interrupts (hunter shot, captain successor …) so the game can go on. */
  async function resolvePending() {
    for (let g = 0; g < 6; g++) {
      st = await gmView();
      const p = st.pending?.[0];
      if (!p) return;
      const target = living().find((x: any) => x.id !== p.seat)?.id ?? null;
      const r = await gmAct({ type: 'pending_resolve', id: p.id, target, accept: false });
      if (!r.ok) await gmAct({ type: 'pending_resolve', id: p.id, target: null, accept: false });
    }
  }
  async function voteAll(target: number) {
    st = await gmView();
    for (const id of st.day.vote.eligible) {
      const tk = tokenFor(id);
      if (tk) await call(tk, `/api/werewolf/rooms/${code}/action`, { as: 'player', action: { type: 'vote_cast', target } });
      else await gmAct({ type: 'vote_cast', seat: id, target });
    }
  }
  await night();
  st = await gmView();

  group(sec, 'Day', 'Dawn: the GM shows the night recap on the TV, then the captain election, discussion and the vote.');
  await shot(gm, 'gm-dawn', 'GM at dawn', { full: true });
  await shot(tv, 'tv-dawn', 'Shared screen at dawn', { wait: 1500 });
  await gmAct({ type: 'recap_set', key: 'N1', tv: true });
  await shot(tv, 'tv-recap', 'Night 1 recap on the shared screen', { wait: 1500 });
  await gmAct({ type: 'recap_set', key: 'N1', tv: false });
  await gmAct({ type: 'start_day' });
  st = await gmView();
  const alivePlayer = () => players.find((p) => st.seats.find((s: any) => s.id === seatId(p.name)).alive)!;
  if (st.day?.stage === 'captain_vote') {
    await shot(alivePlayer().page, 'captain-vote', 'Captain election on a phone', { wait: 1200 });
    await voteAll(living()[0].id);
    await gmAct({ type: 'vote_close' });
    await resolvePending();
  }
  await gmAct({ type: 'speak_start', kind: 'intro', auto: false });
  // A phone player who is not first in the order: shown first as next in line, then on their turn.
  st = await gmView();
  const phoneOf = (id: number) => players.find((p) => seatId(p.name) === id);
  const order: number[] = st.day.speaking.order;
  const k = order.findIndex((id, i) => i > 0 && phoneOf(id));
  const speaker = k > 0 ? phoneOf(order[k])! : alivePlayer();
  const notes = () => speaker.page.evaluate(() => (window as unknown as { __clcNotes: number }).__clcNotes);
  if (k > 0) {
    await gmAct({ type: 'speaker_next', seat: order[k - 1] });
    await shot(speaker.page, 'speaking-next', 'Next in line: a short buzz and chime, "Bạn nói tiếp theo"', { wait: 1200 });
  }
  const before = await notes();
  await gmAct({ type: 'speaker_next', seat: seatId(speaker.name) });
  await gmAct({ type: 'speaker_timer' });
  await shot(speaker.page, 'speaking-turn', 'Your turn: buzz + chime (iPhone too), the phone takes over (big clock, "Nói xong")', { wait: 1500 });
  const played = (await notes()) - before;
  console.log(played >= 4 ? `  🔔 turn chime played (${played} notes)` : `  ⚠ no turn chime on the speaker's phone (${played} notes)`);
  await shot(tv, 'tv-speak', 'Speaking turns on the shared screen', { wait: 1200 });
  await setAway(speaker.page, true);
  await shot(gm, 'gm-speaker-away', 'GM: the speaker switched to another app, so the GM knows to call them out loud', { wait: 1500 });
  await setAway(speaker.page, false);
  const doneBtn = speaker.page.getByRole('button', { name: 'Nói xong', exact: true });
  if (await doneBtn.isVisible()) {
    await doneBtn.click();
    await shot(speaker.page, 'speaking-done', 'After "Nói xong" (manual mode): the clock stops, the GM calls the next one', { wait: 1200 });
    await shot(gm, 'gm-speaker-done', 'GM: told the speaker is done, one tap to call the next', { full: true, wait: 1000 });
    await shot(tv, 'tv-speak-done', 'Shared screen: the speaker is done', { wait: 800 });
    // After a reload nothing has been tapped yet, so the browser blocks sound: the card asks for a tap.
    await speaker.page.reload();
    await shot(speaker.page, 'speaking-sound-locked', 'After a reload: "tap to turn on the turn chime" (browsers need one tap first)', { wait: 2500 });
  } else console.log('  ! no "Nói xong" button on the speaker phone');
  await gmAct({ type: 'vote_start', kind: 'lynch' });
  st = await gmView();
  await shot(alivePlayer().page, 'lynch-vote', 'Lynch vote on a phone', { wait: 1200 });
  await shot(tv, 'tv-vote', 'Shared screen: who has voted, never for whom', { wait: 1200 });
  await shot(tvPhone, 'screen-phone-vote', 'Shared screen on a phone during the vote', { full: true });
  await shot(tvPad, 'screen-ipad-vote', 'Shared screen on an iPad during the vote');
  await shot(gm, 'gm-vote', 'GM during the vote', { full: true });
  await voteAll(living().find((s: any) => s.wolfSide).id);
  await gmAct({ type: 'vote_close' });
  await resolvePending();
  await shot(tv, 'tv-after-vote', 'Vote result', { wait: 1500 });

  // Play on until the game ends: wolves are lynched one by one.
  for (let round = 0; round < 8; round++) {
    st = await gmView();
    if (st.phase === 'end') break;
    if (st.phase === 'day') await gmAct({ type: 'start_night' });
    await night();
    await resolvePending();
    st = await gmView();
    if (st.phase !== 'day') continue;
    await gmAct({ type: 'start_day' });
    st = await gmView();
    if (st.day?.stage === 'captain_vote') {
      await voteAll(living()[0].id);
      await gmAct({ type: 'vote_close' });
    await resolvePending();
    }
    await gmAct({ type: 'speak_start', kind: 'intro', auto: false });
    await gmAct({ type: 'vote_start', kind: 'lynch' });
    st = await gmView();
    await voteAll(living().find((s: any) => s.wolfSide).id);
    await gmAct({ type: 'vote_close' });
    await resolvePending();
  }

  group(sec, 'End of game', 'All roles revealed, the winning side and the game log.');
  await shot(tv, 'tv-end-spotlight', 'Shared screen announcing the final events in turn', { wait: 2500 });
  await shot(tvPhone, 'screen-phone-spotlight', 'The same announcement on a phone', { wait: 200 });
  await shot(tv, 'tv-end', 'Shared screen at the end: winners and revealed roles', { wait: 16000 });
  await shot(tvPhone, 'screen-phone-end', 'Shared screen on a phone at the end', { full: true, wait: 300 });
  await shot(tvPad, 'screen-ipad-end', 'Shared screen on an iPad at the end', { wait: 300 });
  await shot(players[0].page, 'player-end', 'Player phone at the end', { wait: 1500 });
  await shot(gm, 'gm-end', 'GM at the end', { full: true });
  return sec;
}

// ================================================================ badminton
async function badminton(admin: { name: string; value: string }): Promise<Section> {
  const sec: Section = { id: 'badminton', title: 'Badminton tournament', intro: 'A tournament from the Cái Lồng Câu 2026 template (4 teams, round robin, then placement matches), created from the UI. Team and player names are placeholders.', groups: [] };
  const SLUG = 'review-demo';
  const adminHeader = `${admin.name}=${admin.value}`;
  await service.from('badminton_tour_tournaments').delete().eq('slug', SLUG);

  const api = async (path: string, body?: unknown, cookie = adminHeader) => {
    const r = await fetch(`${BASE}/api/badminton-tour/t/${SLUG}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return r.json() as Promise<any>;
  };
  const view = async () => (await api('/view')).state;
  const send = (event: unknown, cookie = adminHeader) => api('/events', { event }, cookie);

  group(sec, 'Create a tournament', 'From the hub into the app: pick a template and name the tournament; the URL is generated from the name.');
  const a = await (await ctx('phone', [admin])).newPage();
  await a.goto(BASE + '/badminton-tour');
  await shot(a, 'home', 'Badminton home (admins see the create form)');
  const anon = await (await ctx('phone')).newPage();
  await anon.goto(BASE + '/badminton-tour');
  await anon.getByRole('button', { name: /Google/ }).scrollIntoViewIfNeeded();
  await shot(anon, 'home-signed-out', 'Signed out: sign in with Google right here to create a tournament');
  await a.fill('#bt-name', 'Giải thử nghiệm');
  await a.fill('#bt-slug', SLUG);
  await a.fill('#bt-venue', 'Sân thử');
  await a.locator('#bt-name').scrollIntoViewIfNeeded();
  await shot(a, 'create', 'Create form, filled in');
  await a.locator('button[type=submit]').click();
  await a.waitForURL(/\/admin/);

  group(sec, 'Tournament admin', 'Results, teams and players, configuration, and a referee for each match.');
  await shot(a, 'admin-results', 'Admin: Results tab');
  await anon.goto(`${BASE}/badminton-tour/t/${SLUG}/admin`);
  await anon.getByRole('button', { name: /Google/ }).waitFor();
  await shot(anon, 'admin-signed-out', 'Admin while signed out: Google sign-in in place');
  const tab = (name: string) => a.getByRole('radio', { name }).or(a.getByRole('button', { name, exact: true })).first().click();
  await tab('Đội & VĐV');
  await shot(a, 'admin-teams', 'Teams & players tab: automatic draw on top, then the editor');
  // Automatic draw: paste a demo list, answer how levels are ordered and how to split, preview, apply.
  await a.fill('#bt-draw-list', Array.from({ length: 20 }, (_, i) => `VĐV ${i + 1}, ${(i % 5) + 1}`).join('\n'));
  await a.getByRole('radio', { name: /Số càng lớn càng giỏi/ }).click();
  await a.getByRole('radio', { name: /^Cân bằng/ }).click();
  await a.getByRole('button', { name: 'Chia đội', exact: true }).click();
  await a.getByRole('region', { name: 'Xem trước' }).waitFor();
  await shot(a, 'admin-draw-full', 'Automatic draw: the two questions answered, then a balanced preview', { full: true });
  await a.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await a.locator('dialog').getByRole('button', { name: 'Áp dụng' }).click();
  await a.getByText('Đã áp dụng kết quả chia đội.').waitFor();
  await tab('Cấu hình');
  await shot(a, 'admin-config', 'Configuration tab: rules as JSON, with readable errors');

  let s = await view();
  const [t1, t2] = [s.ties[s.order[0]], s.ties[s.order[1]]];
  const m1 = t1.matchIds[0];
  const m2 = t2.matchIds[0];
  await api('/admin', { action: 'ref_email', matchId: t1.matchIds[1], email: 'trongtai@example.test' });
  const qr = async (m: string) => (await api('/admin', { action: 'ref_qr', matchId: m })).token as string;
  const tok1 = await qr(m1);
  await a.reload();
  await settle(a, 300);
  await tab('Trọng tài');
  await a.waitForSelector('[data-ref-row]');
  await shot(a, 'admin-referees', 'Referees tab: one referee per match, by QR or email');
  await a.locator(`[data-ref-row="${m1}"]`).getByRole('button', { name: /Hiện mã QR/ }).click();
  await shot(a, 'admin-qr', "A match's single-use QR code", { wait: 1200 });
  await a.keyboard.press('Escape');

  group(sec, 'Referee scoring', 'Scan the code, enter a name, start the match, then score with the tiles or the + / − buttons.');
  const r = await (await ctx('phone')).newPage();
  await r.goto(`${BASE}/badminton-tour/t/${SLUG}/ref?m=${encodeURIComponent(m1)}&k=${tok1}`);
  await r.waitForSelector('#bt-ref-name');
  await r.fill('#bt-ref-name', 'Trọng tài 1');
  await shot(r, 'ref-claim', 'After scanning: enter a name to take the match');
  await r.locator('button[type=submit]').click();
  await r.getByRole('button', { name: /Bắt đầu trận/ }).last().waitFor();
  await shot(r, 'ref-start', 'Pick the first server and start');
  await r.getByRole('button', { name: /Bắt đầu trận/ }).last().click();
  await r.waitForSelector('[data-side=home]:not([disabled])');
  for (const x of 'hhahhahhaah') await r.click(x === 'h' ? '[data-side=home]' : '[data-side=away]');
  await shot(r, 'ref-pad', 'Scoring: tap a tile to add a point, − to take one back', { wait: 1500 });
  await r.goto(`${BASE}/badminton-tour/t/${SLUG}/ref`);
  await shot(r, 'ref-mine', "This referee's matches");
  const nobody = await (await ctx('phone')).newPage();
  await nobody.goto(`${BASE}/badminton-tour/t/${SLUG}/ref`);
  await shot(nobody, 'ref-none', 'Someone with no match assigned');

  // Court 2 scored over the API by a second referee.
  const scan = await fetch(`${BASE}/api/badminton-tour/t/${SLUG}/referee`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ matchId: m2, token: await qr(m2), name: 'Trọng tài 2' }) });
  const ref2 = (scan.headers.get('set-cookie') ?? '').split(';')[0];
  await send({ type: 'match_started', matchId: m2, firstServer: 'away' }, ref2);
  for (const x of 'aahaaha') await send({ type: 'point', matchId: m2, side: x === 'h' ? 'home' : 'away' }, ref2);

  group(sec, 'Live screen and bracket', "The venue TV shows live matches court by court; the bracket follows the organisers' poster.");
  const tv = await (await ctx('tv')).newPage();
  await tv.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await shot(tv, 'tv-live', 'TV: two courts live', { wait: 2000 });
  const p = await (await ctx('phone')).newPage();
  await p.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await shot(p, 'screen-phone', "Live view on a spectator's phone");

  // Results for the whole round robin (quick entry by the admin), with a fixed pattern.
  s = await view();
  const rr = s.order.filter((id: string) => s.ties[id].stageId === s.config.stages[0].id);
  let k = 0;
  const score = () => {
    k++;
    const lose = 8 + ((k * 7) % 16);
    return k % 3 === 0 ? { home: lose, away: 25 } : { home: 25, away: lose };
  };
  for (const [i, tid] of rr.entries()) {
    for (const mid of s.ties[tid].matchIds) await send({ type: 'match_result_set', matchId: mid, games: [score()] });
    if (i === 1) {
      const bt = await (await ctx('tv')).newPage();
      await bt.goto(`${BASE}/badminton-tour/t/${SLUG}/bracket`);
      await shot(bt, 'bracket-mid', 'Bracket mid round robin (provisional standings)', { wait: 1500 });
      await bt.close();
    }
  }
  const bt = await (await ctx('tv')).newPage();
  await bt.goto(`${BASE}/badminton-tour/t/${SLUG}/bracket`);
  await shot(bt, 'bracket-placement', 'Round robin done: placement matches fill in automatically', { wait: 1500 });
  const ov = await (await ctx('phone')).newPage();
  await ov.goto(`${BASE}/badminton-tour/t/${SLUG}`);
  await shot(ov, 'overview', 'Overview on a phone');
  await shot(ov, 'overview-full', 'Overview, full page', { full: true, wait: 300 });

  group(sec, 'Tournament finished', 'Final, third-place match and podium.');
  s = await view();
  for (const tid of s.order.filter((id: string) => !rr.includes(id))) for (const mid of s.ties[tid].matchIds) await send({ type: 'match_result_set', matchId: mid, games: [score()] });
  await send({ type: 'tournament_finished' });
  await tv.reload();
  await shot(tv, 'tv-finished', 'TV when the tournament ends: the champion', { wait: 2500 });
  await bt.reload();
  await shot(bt, 'bracket-podium', 'Bracket and podium', { wait: 2000 });
  const mine = await (await ctx('phone')).newPage();
  await mine.goto(`${BASE}/badminton-tour/t/${SLUG}/bracket?team=t2`);
  await shot(mine, 'bracket-myteam', 'Bracket on a phone, "My team" highlighted');
  await a.goto(`${BASE}/badminton-tour/t/${SLUG}/admin`);
  await a.getByRole('radio', { name: 'Nhật ký' }).or(a.getByRole('button', { name: 'Nhật ký', exact: true })).first().click();
  await shot(a, 'admin-log', 'Log: every change, who made it and when');
  return sec;
}

// ================================================================ run
mkdirSync(SHOTS, { recursive: true });
const manifestPath = `${OUT}/manifest.json`;
const old: Section[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).sections : [];
const sections: Section[] = [];
try {
  const admin = await adminCookie();
  for (const id of ALL) {
    if (!onlyArg.includes(id)) {
      const keep = old.find((x) => x.id === id);
      if (keep) sections.push(keep);
      continue;
    }
    console.log(`\n== ${id}`);
    sectionId = id;
    counter = 0;
    for (const f of readdirSync(SHOTS)) if (f.startsWith(`${id}-`)) rmSync(`${SHOTS}/${f}`);
    sections.push(id === 'hub' ? await hub(admin) : id === 'werewolf' ? await werewolf(admin) : await badminton(admin));
  }
} finally {
  await browser.close();
}
const manifest = { updated: new Date().toISOString().slice(0, 10), sections };
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
// index.html loads this with a <script> tag, so the page works from disk too.
writeFileSync(`${OUT}/manifest.js`, `window.REVIEW = ${JSON.stringify(manifest)};\n`);
console.log(`\nWrote ${sections.reduce((n, s) => n + s.groups.reduce((m, g) => m + g.shots.length, 0), 0)} shots → ${OUT}`);
