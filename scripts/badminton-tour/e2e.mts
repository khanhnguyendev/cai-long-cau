/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * End-to-end acceptance test of badminton-tour against a running app + LOCAL Supabase.
 *
 *   BASE_URL=http://localhost:3100 NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… \
 *   SUPABASE_SERVICE_ROLE_KEY=… node scripts/badminton-tour/e2e.mts [--shots <dir>]
 *
 * Needs two tournaments seeded from presets:
 *   npm run seed:badminton -- --preset cai-long-cau-2026 --slug demo-2026
 *   npm run seed:badminton -- --preset standard-bo3-21 --slug demo-bo3
 *
 * Plays the whole reference tournament: two referee phones score two courts at once while a
 * TV shows /screen (both cards must update independently over Realtime), per-match referees
 * (single-use QR codes, revocation by a newer code), the polling fallback
 * with the WebSocket blocked, quick entry by an admin, standings → placement ties → podium on
 * /bracket, and a best-of-3 tournament (rule change by config only).
 * Creates a password admin user in the local auth (refuses non-local Supabase URLs).
 */
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!SB_URL || !ANON || !SERVICE) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(SB_URL)) throw new Error('Local Supabase only');
const SHOTS = (() => {
  const i = process.argv.indexOf('--shots');
  return i > 0 ? process.argv[i + 1] : null;
})();
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const SLUG = 'demo-2026';
let failures = 0;
function check(cond: unknown, msg: string) {
  console.log(`  ${cond ? '✔' : '✘'} ${msg}`);
  if (!cond) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function shot(page: Page, name: string, fullPage = false) {
  if (!SHOTS) return;
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
}
async function until(fn: () => Promise<boolean>, ms: number, step = 100): Promise<number | null> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn().catch(() => false)) return Date.now() - t0;
    await sleep(step);
  }
  return null;
}

// ---------------------------------------------------------------- admin session (local auth)
async function adminCookie() {
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
  const email = 'bt-e2e-admin@example.test';
  const password = 'e2e-' + Math.random().toString(36).slice(2) + 'Aa1!';
  const list = await admin.auth.admin.listUsers();
  const existing = list.data.users.find((u) => u.email === email);
  if (existing) await admin.auth.admin.updateUserById(existing.id, { password });
  else await admin.auth.admin.createUser({ email, password, email_confirm: true });
  await admin.from('clc_admins').upsert({ email }, { onConflict: 'email' });
  const anon = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error('admin sign-in failed');
  const ref = new URL(SB_URL).hostname.split('.')[0];
  return { name: `sb-${ref}-auth-token`, value: 'base64-' + Buffer.from(JSON.stringify(data.session)).toString('base64url') };
}

// ---------------------------------------------------------------- API helpers
async function view(slug = SLUG): Promise<any> {
  return (await fetch(`${BASE}/api/badminton-tour/t/${slug}/view`, { cache: 'no-store' })).json();
}
let adminHeader = '';
/** Admin makes a fresh single-use QR token for a match (revoking its current referee). */
async function giveQr(matchId: string, slug = SLUG): Promise<string> {
  const r = await fetch(`${BASE}/api/badminton-tour/t/${slug}/admin`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: adminHeader }, body: JSON.stringify({ action: 'ref_qr', matchId }) });
  const j: any = await r.json();
  if (!j.token) throw new Error(`ref_qr ${matchId}: ${JSON.stringify(j)}`);
  return j.token;
}
async function scan(matchId: string, token: string, name: string, slug = SLUG, cookie = ''): Promise<Response> {
  return fetch(`${BASE}/api/badminton-tour/t/${slug}/referee`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ matchId, token, name }) });
}
/** A referee "phone" over the API: scans a new QR for each match, keeping one device cookie. */
async function claim(matchIds: string[], name: string, slug = SLUG, cookie = ''): Promise<string> {
  for (const m of matchIds) {
    const r = await scan(m, await giveQr(m, slug), name, slug, cookie);
    if (!r.ok) throw new Error(`claim ${m}: ${r.status}`);
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0] || cookie;
  }
  return cookie;
}
async function send(cookie: string, event: unknown, slug = SLUG): Promise<any> {
  const r = await fetch(`${BASE}/api/badminton-tour/t/${slug}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ event }) });
  return r.json();
}
/** Play a game rally by rally: loser first, level to l–l, then the winner runs out. */
async function playGame(cookie: string, matchId: string, home: number, away: number, slug = SLUG) {
  const w = home > away ? 'home' : 'away';
  const l = w === 'home' ? 'away' : 'home';
  const lo = Math.min(home, away);
  const hi = Math.max(home, away);
  for (let i = 0; i < lo; i++) {
    await send(cookie, { type: 'point', matchId, side: l }, slug);
    await send(cookie, { type: 'point', matchId, side: w }, slug);
  }
  for (let i = lo; i < hi; i++) await send(cookie, { type: 'point', matchId, side: w }, slug);
}

/** Rallies for one side until the server reports the match done (from any current score). */
async function finish(cookie: string, matchId: string, side: 'home' | 'away', slug = SLUG) {
  for (let i = 0; i < 80; i++) {
    const r = await send(cookie, { type: 'point', matchId, side }, slug);
    if (!r.ok || r.view.state.matches[matchId].status === 'done') return;
  }
}

/** Scan a match's QR in the browser: the claim screen, a name, then the scoring pad. */
async function scanInPage(p: Page, matchId: string, name: string, slug = SLUG) {
  await p.goto(`${BASE}/badminton-tour/t/${slug}/ref?m=${encodeURIComponent(matchId)}&k=${await giveQr(matchId, slug)}`);
  await p.waitForSelector('#bt-ref-name');
  await p.fill('#bt-ref-name', name);
  await p.click('button[type=submit]');
  // the pad (scheduled matches show "Bắt đầu trận" first)
  await p.locator('[data-side=home]').or(p.getByRole('button', { name: /Bắt đầu trận/ })).first().waitFor();
}

async function refLogin(ctx: BrowserContext, matchIds: string[], name: string, slug = SLUG): Promise<Page> {
  const p = await ctx.newPage();
  for (const m of matchIds) await scanInPage(p, m, name, slug);
  await p.goto(`${BASE}/badminton-tour/t/${slug}/ref`);
  await p.waitForSelector('[data-match]');
  return p;
}

async function liveScore(p: Page, matchId: string): Promise<string | null> {
  return p.locator(`[data-live-match="${matchId}"]`).getAttribute('data-score', { timeout: 200 }).catch(() => null);
}

// ---------------------------------------------------------------- run
const browser: Browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const tv = { viewport: { width: 1920, height: 1080 } };
const ipad = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 };
try {
  const admin = await adminCookie();
  adminHeader = `${admin.name}=${admin.value}`;
  console.log('1. Two referees, two courts, one TV (Realtime)');
  const tvCtx = await browser.newContext(tv);
  const screen = await tvCtx.newPage();
  await screen.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await screen.waitForSelector('text=CÁI LỒNG CÂU');
  await shot(screen, 'screen-tv-before');
  const m1 = 'rr:r1:t1-t2:AB';
  const m2 = 'rr:r1:t3-t4:AB';
  const r1 = await refLogin(await browser.newContext(phone), [m1], 'Trọng tài sân 1');
  const r2 = await refLogin(await browser.newContext(phone), [m2], 'Trọng tài sân 2');
  check((await r1.locator('[data-match]').count()) === 1, 'each referee phone scanned its QR and sees only its own match');
  await r1.click(`[data-match="${m1}"]`);
  await r2.click(`[data-match="${m2}"]`);
  await shot(r1, 'ref-start');
  await r1.getByRole('button', { name: /Bắt đầu trận/ }).last().click();
  await r2.getByRole('button', { name: /Bắt đầu trận/ }).last().click();
  await r1.waitForSelector('[data-side=home]:not([disabled])');
  await r2.waitForSelector('[data-side=away]:not([disabled])');
  check(await until(async () => (await liveScore(screen, m1)) === '0-0' && (await liveScore(screen, m2)) === '0-0', 5000), 'TV shows two live cards (court 1 and court 2)');
  // court 1 scores 3 for home while court 2 scores 2 for away
  const t0 = Date.now();
  await Promise.all([
    (async () => {
      for (let i = 0; i < 3; i++) await r1.click('[data-side=home]');
    })(),
    (async () => {
      for (let i = 0; i < 2; i++) await r2.click('[data-side=away]');
    })(),
  ]);
  const both = await until(async () => (await liveScore(screen, m1)) === '3-0' && (await liveScore(screen, m2)) === '0-2', 5000);
  check(both !== null, `both cards updated independently (${Date.now() - t0} ms for 5 taps on 2 courts)`);
  // single-point latency
  const lat: number[] = [];
  for (let i = 0; i < 5; i++) {
    const before = (await liveScore(screen, m1))!;
    const [h] = before.split('-').map(Number);
    await r1.click('[data-side=home]');
    const ms = await until(async () => (await liveScore(screen, m1)) === `${h + 1}-0`, 5000, 25);
    if (ms !== null) lat.push(ms);
  }
  lat.sort((a, b) => a - b);
  check(lat.length === 5 && lat[4] < 1500, `referee tap → TV: median ${lat[2]} ms, max ${lat[4]} ms (Realtime)`);
  await r2.click('[data-side=home]');
  await until(async () => (await liveScore(screen, m2)) === '1-2', 3000);
  await shot(screen, 'screen-tv-live');
  await shot(r1, 'ref-pad');
  const ipadPage = await (await browser.newContext(ipad)).newPage();
  await ipadPage.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await ipadPage.waitForSelector(`[data-live-match="${m1}"]`);
  await shot(ipadPage, 'screen-ipad-live');
  const phonePage = await (await browser.newContext(phone)).newPage();
  await phonePage.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await phonePage.waitForSelector(`[data-live-match="${m1}"]`);
  await shot(phonePage, 'screen-phone-live');

  console.log('2. Fallback without Realtime (WebSocket blocked)');
  const offCtx = await browser.newContext(phone);
  // Block only Supabase Realtime (not the dev server's own socket).
  await offCtx.routeWebSocket((u) => u.pathname.includes('/realtime/v1/'), (ws) => ws.close());
  const off = await offCtx.newPage();
  await off.goto(`${BASE}/badminton-tour/t/${SLUG}/screen`);
  await off.waitForSelector(`[data-live-match="${m1}"]`);
  // From here an API "phone" takes court 1 and 2 over (a newer QR revokes the browser referees).
  let refApi = await claim([m1, m2, 'rr:r1:t1-t2:DE'], 'API');
  const s0 = (await liveScore(off, m1))!;
  await send(refApi, { type: 'point', matchId: m1, side: 'away' });
  const [h0, a0] = s0.split('-').map(Number);
  const fb = await until(async () => (await liveScore(off, m1)) === `${h0}-${a0 + 1}`, 8000);
  check(fb !== null && fb < 5000, `polling fallback updated the screen in ${fb} ms`);

  console.log('3. Finish lượt 1 point by point, the rest by quick entry (admin)');
  await finish(refApi, m1, 'home');
  const after1 = (await view()).state.matches[m1];
  check(after1.status === 'done' && after1.winner === 'home', `court 1 AB finished ${after1.games[0].home}–${after1.games[0].away}`);
  await finish(refApi, m2, 'away');
  const result = (matchId: string, h: number, a: number, slug = SLUG) => send(adminHeader, { type: 'match_result_set', matchId, games: [{ home: h, away: a }] }, slug);
  // referees may not quick-enter
  const denied = await send(refApi, { type: 'match_result_set', matchId: 'rr:r1:t1-t2:DE', games: [{ home: 25, away: 3 }] });
  check(denied.ok === false && denied.error === 'forbidden', 'referees cannot quick-enter results');
  // one referee per match: a new code revokes the API phone, and a code works only once
  const tk = await giveQr('rr:r1:t1-t2:DE');
  const revoked = await send(refApi, { type: 'match_started', matchId: 'rr:r1:t1-t2:DE' });
  check(revoked.error === 'not_referee', 'a new QR revokes the previous referee of the match');
  check((await scan('rr:r1:t1-t2:DE', tk, 'Ai đó')).ok, 'the new QR works once…');
  check((await scan('rr:r1:t1-t2:DE', tk, 'Người khác')).status === 410, '…and a second scan is refused');
  const other = await send(refApi, { type: 'match_started', matchId: 'rr:r1:t1-t2:AC' });
  check(other.error === 'not_referee', 'a referee cannot score a match that is not theirs');
  const bad = await result('rr:r1:t1-t2:DE', 25, 24);
  check(bad.ok === false && bad.error === 'result_invalid_game', 'quick entry rejects 25–24 (win by 2)');
  await result('rr:r1:t1-t2:DE', 25, 21);
  await result('rr:r1:t1-t2:AC', 27, 29);
  await result('rr:r1:t3-t4:DE', 30, 29);
  await result('rr:r1:t3-t4:AC', 25, 17);
  await result('rr:r2:t1-t3:AB', 25, 19);
  await result('rr:r2:t1-t3:DE', 22, 25);
  await result('rr:r2:t1-t3:AC', 25, 23);
  await result('rr:r2:t2-t4:AB', 25, 12);
  await result('rr:r2:t2-t4:DE', 25, 20);
  await result('rr:r2:t2-t4:AC', 18, 25);
  let v = await view();
  check(v.state.stages[0].tables[0].provisional === true, 'standings are provisional after lượt 2');
  const brTv = await (await browser.newContext(tv)).newPage();
  await brTv.goto(`${BASE}/badminton-tour/t/${SLUG}/bracket`);
  await brTv.waitForSelector('text=Bảng xếp hạng');
  await shot(brTv, 'bracket-tv-mid');
  const brPhone = await (await browser.newContext(phone)).newPage();
  await brPhone.goto(`${BASE}/badminton-tour/t/${SLUG}/bracket?team=t3`);
  await brPhone.waitForSelector('text=Đội của tôi');
  await shot(brPhone, 'bracket-phone-myteam');

  await result('rr:r3:t1-t4:AB', 25, 10);
  await result('rr:r3:t1-t4:DE', 25, 15);
  await result('rr:r3:t1-t4:AC', 25, 21);
  await result('rr:r3:t2-t3:AB', 21, 25);
  await result('rr:r3:t2-t3:DE', 25, 23);
  await result('rr:r3:t2-t3:AC', 26, 28);
  v = await view();
  const table = v.state.stages[0].tables[0];
  const order = table.rows.map((r: any) => r.team);
  console.log(`     standings: ${table.rows.map((r: any) => `${r.rank}.${r.team} ${r.points}đ ${r.matchesWon}-${r.matchesLost} ${r.pointsFor - r.pointsAgainst > 0 ? '+' : ''}${r.pointsFor - r.pointsAgainst}`).join(' | ')}`);
  check(table.provisional === false, 'round robin complete: standings final');
  check(v.state.ties['final:p12'].home === order[0] && v.state.ties['final:p12'].away === order[1], `Chung kết filled automatically: ${order[0]} vs ${order[1]}`);
  check(v.state.ties['final:p34'].home === order[2] && v.state.ties['final:p34'].away === order[3], `Tranh hạng Ba/Tư filled: ${order[2]} vs ${order[3]}`);
  await brTv.waitForTimeout(1500);
  await shot(brTv, 'bracket-tv-placement');

  console.log('4. Placement ties live on the TV, then the podium');
  await scanInPage(r1, 'final:p12:AB', 'Trọng tài sân 1');
  await r1.getByRole('button', { name: /Bắt đầu trận/ }).last().click();
  await r1.waitForSelector('[data-side=home]:not([disabled])');
  for (let i = 0; i < 6; i++) await r1.click(i % 3 ? '[data-side=home]' : '[data-side=away]');
  await scanInPage(r2, 'final:p34:AB', 'Trọng tài sân 2');
  await r2.getByRole('button', { name: /Bắt đầu trận/ }).last().click();
  await r2.waitForSelector('[data-side=away]:not([disabled])');
  for (let i = 0; i < 4; i++) await r2.click('[data-side=away]');
  check(await until(async () => (await liveScore(screen, 'final:p12:AB')) === '4-2' && (await liveScore(screen, 'final:p34:AB')) === '0-4', 5000), 'TV shows both placement matches live');
  await shot(screen, 'screen-tv-final-live');
  refApi = await claim(['final:p12:AB', 'final:p34:AB', 'final:p34:AC'], 'API', SLUG, refApi);
  await finish(refApi, 'final:p12:AB', 'home');
  v = await view();
  const fin = v.state.matches['final:p12:AB'];
  check(fin.status === 'done', `final AB done ${fin.games[0].home}–${fin.games[0].away}`);
  await result('final:p12:DE', 21, 25);
  await result('final:p12:AC', 25, 22);
  await finish(refApi, 'final:p34:AB', 'away');
  await result('final:p34:DE', 25, 18);
  await result('final:p34:AC', 19, 25);
  v = await view();
  check(v.state.podium.length === 4, `podium: ${v.state.podium.map((p: any) => `${p.place}.${p.team}`).join(' ')}`);
  const finished = await send(adminHeader, { type: 'tournament_finished' });
  check(finished.ok, 'admin finished the tournament');
  const late = await send(refApi, { type: 'undo', matchId: 'final:p34:AC' });
  check(late.ok === false && late.error === 'tournament_finished', 'no scoring after the tournament is finished');
  await screen.waitForTimeout(1500);
  await shot(screen, 'screen-tv-finished');
  await brTv.reload();
  await brTv.waitForSelector('text=Bục vinh quang');
  await shot(brTv, 'bracket-tv-podium');

  console.log('5. Admin screens');
  const adminCtx = await browser.newContext({ ...phone });
  await adminCtx.addCookies([{ name: admin.name, value: admin.value, url: BASE }]);
  const ad = await adminCtx.newPage();
  await ad.goto(`${BASE}/badminton-tour/t/${SLUG}/admin`);
  await ad.waitForSelector('text=Kết quả');
  await shot(ad, 'admin-results');
  await ad.getByRole('radio', { name: 'Cấu hình' }).click().catch(async () => ad.getByText('Cấu hình', { exact: true }).click());
  await ad.waitForSelector('textarea');
  await ad.locator('textarea').fill(JSON.stringify({ ...v.state.config, scoring: { rally25: { bestOf: 2, pointsToWin: 25, winBy: 2, cap: 20 } } }, null, 2));
  await ad.waitForSelector('text=bestOf');
  await ad.locator('textarea').evaluate((el) => ((el as HTMLTextAreaElement).style.height = '30vh'));
  await shot(ad, 'admin-config-errors', true);
  const log = await (await fetch(`${BASE}/api/badminton-tour/t/${SLUG}/admin`, { headers: { cookie: adminHeader } })).json();
  check(log.log.some((e: any) => e.actor.startsWith('referee:')) && log.log.some((e: any) => e.actor.startsWith('admin:')), `audit log has ${log.eventCount} events with referee and admin actors`);

  console.log('6. Rule change by config only: best of 3 to 21 (demo-bo3)');
  const vb = await view('demo-bo3');
  const mb = vb.state.ties[vb.state.order[0]].matchIds[0];
  let rb = await claim([mb], 'API', 'demo-bo3');
  await playGame(rb, mb, 21, 15, 'demo-bo3');
  let mm = (await view('demo-bo3')).state.matches[mb];
  check(mm.status === 'live' && mm.gamesWon.home === 1, `after 21–15 the match is still live (game 1–0, best of 3)`);
  await playGame(rb, mb, 18, 21, 'demo-bo3');
  await playGame(rb, mb, 20, 20, 'demo-bo3');
  const pb = await (await browser.newContext(phone)).newPage();
  await scanInPage(pb, mb, 'Trọng tài', 'demo-bo3');
  await shot(pb, 'ref-pad-bo3-deuce');
  rb = await claim([mb], 'API', 'demo-bo3', rb);
  await playGame(rb, mb, 2, 0, 'demo-bo3');
  mm = (await view('demo-bo3')).state.matches[mb];
  check(mm.status === 'done' && mm.games.length === 3 && mm.games[2].home === 22 && mm.games[2].away === 20, `decider 22–20 ends it 2–1 (${mm.games.map((g: any) => `${g.home}–${g.away}`).join(', ')})`);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
