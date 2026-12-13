import { describe, expect, it } from 'vitest';
import { suggestDeck, validateDeck } from '../deck';
import { DEFAULT_SETTINGS } from '../game';
import { startNight } from '../night';
import { projectPlayer, projectPublic } from '../projections';
import type { GameState } from '../types';
import { GM, P, Sim } from './helpers';

const ROLES8 = ['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'elder'] as const;

/** Structural leak checks on every projection of a state. */
function assertNoLeaks(s: GameState) {
  const now = 0;
  const pub = projectPublic(s, 'screen', now);
  const pubJson = JSON.stringify(pub);
  expect(pubJson).not.toContain('[GM]');
  expect(pubJson).not.toContain('"actions"');
  expect(pubJson).not.toContain('originalRole');
  for (const ps of pub.seats) {
    const real = s.seats.find((x) => x.id === ps.id)!;
    const revealed = s.phase === 'end' || real.roleRevealed || (!real.alive && s.settings.revealRolesOnDeath);
    if (!revealed) expect(ps.role).toBeNull();
  }
  if (!s.settings.publicVote) expect(pub.lastVote?.ballots).toBeUndefined();
  for (const me of s.seats) {
    const v = projectPlayer(s, me.id, now);
    const j = JSON.stringify(v);
    expect(j).not.toContain('[GM]');
    expect(j).not.toContain('"actions"');
    for (const n of v.notes) expect(s.privateNotes.some((x) => x.seat === me.id && x.text === n.text)).toBe(true);
    for (const ps of v.seats) {
      const real = s.seats.find((x) => x.id === ps.id)!;
      const revealed = s.phase === 'end' || real.roleRevealed || (!real.alive && s.settings.revealRolesOnDeath);
      if (!revealed) expect(ps.role).toBeNull();
    }
    if (me.alive && s.phase !== 'end') expect(v.allRoles).toBeNull();
    if (!me.wolfSide) {
      expect(v.pack).toEqual([]);
      expect(v.peekAlert).toBeNull();
      expect(v.prompt?.wolfVotes).toBeUndefined();
    }
    if (v.prompt) expect(s.night?.steps[s.night.idx].actors.includes(me.id) || v.prompt.step === 'peek').toBe(true);
  }
}

describe('deck', () => {
  it('suggested decks are valid for 6..20 players', () => {
    for (const preset of ['basic', 'advanced', 'full'] as const) {
      for (let n = 6; n <= 20; n++) {
        const d = suggestDeck(preset, n);
        const c = validateDeck(d, n, DEFAULT_SETTINGS);
        expect(c.errors, `${preset} ${n}: ${c.errors.join(',')}`).toEqual([]);
      }
    }
  });
  it('rejects wrong deck size', () => {
    const c = validateDeck({ werewolf: 1, villager: 3 }, 6, DEFAULT_SETTINGS);
    expect(c.errors.length).toBeGreaterThan(0);
  });
});

describe('manual mode: two full nights', () => {
  it('runs night → day → night and ends with a village win', () => {
    const g = new Sim({ nightMode: 'manual' });
    g.dealAs([...ROLES8]);
    const id = (n: string) => g.id(n);
    expect(g.s.night!.steps.map((x) => x.key)).toEqual(['guard', 'seer', 'wolves', 'witch']);
    assertNoLeaks(g.s);

    // Night 1
    g.ok({ type: 'night_submit', step: 'guard', data: { target: id('Khoa') } });
    g.ok({ type: 'night_submit', step: 'seer', data: { target: id('An') } });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: id('Khoa') } });
    g.ok({ type: 'night_submit', step: 'witch', data: { heal: null, poison: null } });
    expect(g.s.phase).toBe('day');
    expect(g.s.seats.every((p) => p.alive)).toBe(true);
    expect(g.s.privateNotes.find((n) => n.seat === id('Chi'))?.text).toContain('Ma Sói');
    assertNoLeaks(g.s);

    // Day 1: captain + lynch
    g.ok({ type: 'start_day' });
    expect(g.s.day!.stage).toBe('captain_vote');
    for (const p of g.s.seats) g.ok({ type: 'vote_cast', target: id('Chi') }, P(p.id));
    g.ok({ type: 'vote_close' });
    expect(g.s.captain).toBe(id('Chi'));
    g.ok({ type: 'speak_start', kind: 'intro', auto: false });
    g.ok({ type: 'vote_start', kind: 'lynch' });
    g.ok({ type: 'vote_cast', target: id('Chi') }, P(id('An')));
    g.ok({ type: 'vote_cast', target: id('Chi') }, P(id('Bình')));
    for (const n of ['Chi', 'Dũng', 'Giang', 'Hà', 'Khoa']) g.ok({ type: 'vote_cast', target: id('An') }, P(id(n)));
    g.ok({ type: 'vote_cast', target: 'blank' }, P(id('Lan')));
    assertNoLeaks(g.s);
    g.ok({ type: 'vote_close' });
    expect(g.seat('An').alive).toBe(false);
    expect(g.s.votes.at(-1)!.tally[String(id('An'))]).toBe(6); // captain counts double
    assertNoLeaks(g.s);
    g.ok({ type: 'start_night' });

    // Night 2
    expect(g.s.nightNum).toBe(2);
    expect(g.err({ type: 'night_submit', step: 'guard', data: { target: id('Khoa') } })).toContain('hai đêm');
    g.ok({ type: 'night_submit', step: 'guard', data: { target: id('Chi') } });
    g.ok({ type: 'night_submit', step: 'seer', data: { target: id('Bình') } });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: id('Lan') } });
    expect(g.s.night!.steps[g.s.night!.idx].key).toBe('witch');
    g.ok({ type: 'night_submit', step: 'witch', data: { heal: null, poison: id('Bình') } });
    // Elder survives first bite, Bình poisoned → no wolves left
    expect(g.seat('Lan').alive).toBe(true);
    expect(g.seat('Lan').elderLives).toBe(1);
    expect(g.seat('Bình').alive).toBe(false);
    expect(g.s.phase).toBe('end');
    expect(g.s.winner).toBe('village');
    assertNoLeaks(g.s);
  });

  it('blocks on errors and asks to acknowledge warnings', () => {
    const g = new Sim({ nightMode: 'manual' });
    g.dealAs([...ROLES8]);
    const w = g.warn({ type: 'night_submit', step: 'guard', data: { target: null } });
    expect(w.join()).toContain('không bảo vệ');
    g.ack({ type: 'night_submit', step: 'guard', data: { target: null } });
    g.ok({ type: 'night_submit', step: 'seer', data: { target: g.id('An') } });
    expect(g.err({ type: 'night_submit', step: 'wolves', data: { target: g.id('Bình') } })).toContain('đồng loại');
  });
});

describe('auto mode: two full nights with decoys and wolf consensus', () => {
  it('advances by time and keeps secrets', () => {
    const roles = ['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'little_girl', 'villager', 'villager'] as const;
    const g = new Sim({ nightMode: 'auto', nightStepSeconds: 25 });
    g.dealAs([...roles]);
    const id = (n: string) => g.id(n);
    expect(g.s.night!.steps.map((x) => x.key)).toEqual(['seer', 'wolves', 'witch']);

    // seer acts; step does not end before its random minimum
    g.ok({ type: 'night_act', step: 'seer', data: { target: id('An') } }, P(id('Chi')));
    expect(g.step().done).toBe(true);
    g.ok({ type: 'tick' });
    expect(g.step().key).toBe('seer');
    g.advance(13_000).ok({ type: 'tick' });
    expect(g.step().key).toBe('wolves');

    // non-actors get no prompt; little girl peeks; wolves reach consensus
    expect(projectPlayer(g.s, id('Khoa'), g.now).prompt).toBeNull();
    expect(projectPlayer(g.s, id('Hà'), g.now).prompt?.step).toBe('peek');
    g.ok({ type: 'peek' }, P(id('Hà')));
    expect(g.err({ type: 'peek' }, P(id('Hà')))).toContain('rồi');
    expect(projectPlayer(g.s, id('An'), g.now).peekAlert).not.toBeNull();
    expect(g.err({ type: 'wolf_vote', target: id('Bình') }, P(id('An')))).toContain('đồng loại');
    g.ok({ type: 'wolf_vote', target: id('Khoa') }, P(id('An')));
    expect(g.step().done).toBe(false);
    g.ok({ type: 'wolf_vote', target: id('Khoa') }, P(id('Bình')));
    expect(g.step().done).toBe(true);
    assertNoLeaks(g.s);
    g.advance(13_000).ok({ type: 'tick' });
    expect(g.step().key).toBe('witch');
    expect(projectPlayer(g.s, id('Dũng'), g.now).prompt?.victims).toEqual([id('Khoa')]);
    g.ok({ type: 'night_act', step: 'witch', data: { heal: null, poison: null } }, P(id('Dũng')));
    g.advance(13_000).ok({ type: 'tick' });
    expect(g.s.phase).toBe('day');
    expect(g.seat('Khoa').alive).toBe(false);
    assertNoLeaks(g.s);

    // Day 1
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_close' }); // nobody voted → random captain
    expect(g.s.captain).not.toBeNull();
    g.ok({ type: 'vote_start', kind: 'lynch' });
    for (const p of g.s.seats.filter((x) => x.alive)) {
      g.ok({ type: 'vote_cast', target: p.name === 'An' ? id('Chi') : id('An') }, P(p.id));
    }
    g.advance(41_000).ok({ type: 'tick' }); // vote deadline
    expect(g.seat('An').alive).toBe(false);
    g.ok({ type: 'start_night' });

    // Night 2: seer times out (skip), Bình kills Chi, witch heals Chi
    expect(g.step().key).toBe('seer');
    g.advance(26_000).ok({ type: 'tick' });
    expect(g.step().key).toBe('wolves');
    g.ok({ type: 'wolf_vote', target: id('Chi') }, P(id('Bình')));
    g.advance(13_000).ok({ type: 'tick' });
    expect(g.step().key).toBe('witch');
    g.ok({ type: 'night_act', step: 'witch', data: { heal: id('Chi'), poison: null } }, P(id('Dũng')));
    g.advance(13_000).ok({ type: 'tick' });
    expect(g.s.phase).toBe('day');
    expect(g.s.dayNum).toBe(2);
    expect(g.seat('Chi').alive).toBe(true);
    assertNoLeaks(g.s);
  });

  it('dead roles still get a decoy step with a random duration', () => {
    const roles = ['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager'] as const;
    const g = new Sim({ nightMode: 'auto' });
    g.dealAs([...roles]);
    g.s.seats.find((p) => p.role === 'seer')!.alive = false;
    // restart night 2 with the seer dead
    g.s.night = null;
    startNight(g.s, g.now, g.rng);
    const st = g.step();
    expect(st.key).toBe('seer');
    expect(st.actors).toEqual([]);
    expect(st.endAt).not.toBeNull();
    expect(st.endAt! - g.now).toBeGreaterThanOrEqual(7000);
  });
});

describe('rules', () => {
  it('guard + witch on the same target: toggle survives/dies', () => {
    for (const mode of ['survives', 'dies'] as const) {
      const g = new Sim({ guardWitchSameTarget: mode });
      g.dealAs([...ROLES8]);
      const k = g.id('Khoa');
      g.ok({ type: 'night_submit', step: 'guard', data: { target: k } });
      g.ok({ type: 'night_submit', step: 'seer', data: { target: g.id('An') } });
      g.ok({ type: 'night_submit', step: 'wolves', data: { target: k } });
      g.ok({ type: 'night_submit', step: 'witch', data: { heal: k, poison: null } });
      expect(g.seat('Khoa').alive).toBe(mode === 'survives');
    }
  });

  it('lovers die together and hunter must shoot', () => {
    const g = new Sim();
    g.dealAs(['werewolf', 'werewolf', 'cupid', 'hunter', 'villager', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'cupid', data: { lovers: [g.id('Dũng'), g.id('Giang')] } });
    g.ok({ type: 'night_submit', step: 'lovers', data: {} });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: g.id('Giang') } });
    expect(g.seat('Giang').alive).toBe(false);
    expect(g.seat('Dũng').alive).toBe(false);
    expect(g.s.pending[0]?.kind).toBe('hunter');
    expect(g.err({ type: 'start_day' })).toContain('Thợ Săn');
    g.ok({ type: 'pending_resolve', id: g.s.pending[0].id, target: g.id('An') }, P(g.id('Dũng')));
    expect(g.seat('An').alive).toBe(false);
  });

  it('blank votes >= top → nobody lynched; idiot survives and loses vote', () => {
    const g = new Sim({ captainEnabled: false });
    g.dealAs(['werewolf', 'werewolf', 'idiot', 'seer', 'villager', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'seer', data: { target: g.id('An') } });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_start', kind: 'lynch' });
    g.ok({ type: 'vote_cast', target: g.id('Chi') }, P(g.id('An')));
    g.ok({ type: 'vote_cast', target: 'blank' }, P(g.id('Bình')));
    g.ok({ type: 'vote_close' }); // 1 vs 1 blank (+6 none) → nobody
    expect(g.s.seats.every((p) => p.alive)).toBe(true);
    expect(g.s.votes.at(-1)!.result).toBeNull();
    // second day: idiot
    g.ok({ type: 'start_night' });
    g.ok({ type: 'night_submit', step: 'seer', data: { target: g.id('Bình') } });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_start', kind: 'lynch' });
    expect(g.err({ type: 'vote_cast', target: 'blank' }, P(g.id('An')))).toContain('trắng');
    for (const p of g.s.seats) g.ok({ type: 'vote_cast', target: g.id('Chi') }, P(p.id));
    g.ok({ type: 'vote_close' });
    expect(g.seat('Chi').alive).toBe(true);
    expect(g.seat('Chi').idiotRevealed).toBe(true);
    expect(projectPublic(g.s, 'screen', 0).seats.find((p) => p.name === 'Chi')!.lostVote).toBe(true);
  });

  it('knight rust kills the first wolf to the left the next night', () => {
    const g = new Sim();
    g.dealAs(['knight', 'villager', 'werewolf', 'villager', 'werewolf', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: g.id('An') } });
    expect(g.seat('An').alive).toBe(false);
    expect(g.s.pendingKnightRust).toBe(g.id('Chi'));
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_close' });
    g.ok({ type: 'start_night' });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    expect(g.seat('Chi').alive).toBe(false);
  });

  it('tie → revote → still tied → nobody; scapegoat variant', () => {
    const g = new Sim({ captainEnabled: false });
    g.dealAs(['werewolf', 'werewolf', 'scapegoat', 'villager', 'villager', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_start', kind: 'lynch' });
    const split = (x: Sim) => {
      for (const n of ['An', 'Chi', 'Dũng', 'Giang']) x.ok({ type: 'vote_cast', target: x.id('Bình') }, P(x.id(n)));
      for (const n of ['Bình', 'Hà', 'Khoa', 'Lan']) x.ok({ type: 'vote_cast', target: x.id('An') }, P(x.id(n)));
    };
    split(g);
    g.ok({ type: 'vote_close' });
    expect(g.s.day!.vote?.round).toBe(2);
    split(g);
    g.ok({ type: 'vote_close' });
    expect(g.s.seats.every((p) => p.alive)).toBe(true);

    const h = new Sim({ captainEnabled: false, tieRule: 'scapegoat' });
    h.dealAs(['werewolf', 'werewolf', 'scapegoat', 'villager', 'villager', 'villager', 'villager', 'villager']);
    h.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    h.ok({ type: 'start_day' });
    h.ok({ type: 'vote_start', kind: 'lynch' });
    split(h);
    h.ok({ type: 'vote_close' });
    expect(h.seat('Chi').alive).toBe(false);
    expect(h.s.pending[0].kind).toBe('scapegoat_choose');
  });

  it('house rule: defense then live/die confirmation (tie = live)', () => {
    const g = new Sim({ captainEnabled: false, houseRuleDefense: true });
    g.dealAs(['werewolf', 'werewolf', 'villager', 'villager', 'villager', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    g.ok({ type: 'start_day' });
    g.ok({ type: 'vote_start', kind: 'lynch' });
    for (const p of g.s.seats) g.ok({ type: 'vote_cast', target: p.name === 'An' ? g.id('Chi') : g.id('An') }, P(p.id));
    g.ok({ type: 'vote_close' });
    expect(g.s.day!.stage).toBe('defense');
    g.advance(61_000).ok({ type: 'tick' });
    expect(g.s.day!.stage).toBe('confirm_vote');
    expect(g.s.day!.vote!.eligible).not.toContain(g.id('An'));
    g.ok({ type: 'vote_cast', target: 'die' }, P(g.id('Chi')));
    g.ok({ type: 'vote_cast', target: 'live' }, P(g.id('Dũng')));
    g.ok({ type: 'vote_close' });
    expect(g.seat('An').alive).toBe(true);
  });

  it('speaker_done: auto moves on, manual tells the GM, defense goes to the vote', () => {
    const g = new Sim({ captainEnabled: false, houseRuleDefense: true });
    g.dealAs(['werewolf', 'werewolf', 'villager', 'villager', 'villager', 'villager', 'villager', 'villager']);
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: null }, ack: true });
    g.ok({ type: 'start_day' });

    // auto: the next speaker starts with a fresh clock
    g.ok({ type: 'speak_start', kind: 'intro', auto: true });
    const [first, second] = g.s.day!.speaking!.order;
    expect(g.err({ type: 'speaker_done' }, P(second))).toContain('Chưa đến lượt');
    expect(g.err({ type: 'speaker_done' })).toContain('người chơi');
    g.advance(5_000).ok({ type: 'speaker_done' }, P(first));
    expect(g.s.day!.speaking!.current).toBe(second);
    expect(g.s.day!.speaking!.deadline).toBe(g.now + g.s.settings.introSeconds * 1000);

    // manual: the clock stops, the turn stays until the GM calls the next speaker
    g.ok({ type: 'speak_start', kind: 'debate', auto: false });
    g.ok({ type: 'speaker_timer' });
    g.ok({ type: 'speaker_done' }, P(first));
    let sp = g.s.day!.speaking!;
    expect(sp.current).toBe(first);
    expect(sp.finished).toBe(true);
    expect(sp.deadline).toBeNull();
    const pub = projectPublic(g.s, 'screen', g.now);
    expect(pub.day!.speaking!.finished).toBe(true);
    g.ok({ type: 'speaker_next' });
    sp = g.s.day!.speaking!;
    expect(sp.current).toBe(second);
    expect(sp.finished).toBe(false);

    // defense: ending early opens the live-or-die vote
    g.ok({ type: 'vote_start', kind: 'lynch' });
    for (const p of g.s.seats) g.ok({ type: 'vote_cast', target: p.name === 'An' ? g.id('Chi') : g.id('An') }, P(p.id));
    g.ok({ type: 'vote_close' });
    expect(g.s.day!.stage).toBe('defense');
    g.ok({ type: 'speaker_done' }, P(g.id('An')));
    expect(g.s.day!.stage).toBe('confirm_vote');
  });

  it('set_locked: GM only, shown to the screen, kept across a restart', () => {
    const g = new Sim();
    expect(g.err({ type: 'set_locked', locked: true }, P(g.id('An')))).toContain('quản trò');
    g.ok({ type: 'set_locked', locked: true });
    expect(projectPublic(g.s, 'screen', g.now).locked).toBe(true);
    g.dealAs([...ROLES8]);
    g.ok({ type: 'restart' });
    expect(g.s.locked).toBe(true);
    g.ok({ type: 'set_locked', locked: false });
    expect(projectPublic(g.s, 'screen', g.now).locked).toBe(false);
  });

  it('players cannot do GM actions or act out of turn', () => {
    const g = new Sim({ nightMode: 'auto' });
    g.dealAs([...ROLES8]);
    expect(g.err({ type: 'night_skip' }, P(1))).toContain('quản trò');
    expect(g.err({ type: 'night_act', step: 'seer', data: { target: 1 } }, P(g.id('Khoa')))).toBeTruthy();
    expect(g.err({ type: 'recap_set', key: 'N1', tv: true }, P(1))).toContain('quản trò');
  });

  it('recaps are only visible after the GM shows them', () => {
    const g = new Sim();
    g.dealAs([...ROLES8]);
    g.ok({ type: 'night_submit', step: 'guard', data: { target: g.id('Khoa') } });
    g.ok({ type: 'night_submit', step: 'seer', data: { target: g.id('An') } });
    g.ok({ type: 'night_submit', step: 'wolves', data: { target: g.id('Hà') } });
    g.ok({ type: 'night_submit', step: 'witch', data: { heal: null, poison: null } });
    expect(projectPublic(g.s, 'screen', 0).recaps).toEqual([]);
    g.ok({ type: 'recap_set', key: 'N1', tv: true });
    expect(projectPublic(g.s, 'screen', 0).recaps.length).toBe(1);
    expect(projectPublic(g.s, 'player', 0).recaps).toEqual([]);
    const txt = JSON.stringify(projectPublic(g.s, 'screen', 0).recaps);
    expect(txt).not.toContain('Bảo Vệ bảo vệ');
    g.ok({ type: 'recap_set', key: 'N1', players: true });
    expect(projectPublic(g.s, 'player', 0).recaps.length).toBe(1);
    void GM;
  });
});
