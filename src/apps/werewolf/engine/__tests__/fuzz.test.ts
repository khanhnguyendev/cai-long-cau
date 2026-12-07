import { describe, expect, it } from 'vitest';
import { runBots } from '../bots';
import { suggestDeck } from '../deck';
import { apply, createGame, type Action } from '../game';
import { changedAudiences, projectPlayer, projectPublic } from '../projections';
import { seeded } from '../rng';
import type { Actor, GameState } from '../types';
import { P, Sim } from './helpers';

const GM: Actor = { kind: 'gm' };

function leakCheck(s: GameState) {
  for (const me of s.seats) {
    const v = projectPlayer(s, me.id, 0);
    for (const ps of v.seats) {
      const real = s.seats.find((x) => x.id === ps.id)!;
      const revealed = s.phase === 'end' || real.roleRevealed || (!real.alive && s.settings.revealRolesOnDeath);
      if (!revealed) expect(ps.role).toBeNull();
    }
    if (me.alive && s.phase !== 'end') expect(v.allRoles).toBeNull();
    if (!me.wolfSide) expect(v.pack).toEqual([]);
    const j = JSON.stringify(v);
    expect(j).not.toContain('[GM]');
  }
  expect(JSON.stringify(projectPublic(s, 'screen', 0))).not.toContain('[GM]');
}

describe('fuzz: full bot games (auto mode, full deck)', () => {
  for (let seed = 1; seed <= 40; seed++) {
    it(`seed ${seed}`, () => {
      const rng = seeded(seed);
      const players = 8 + (seed % 9);
      let s = createGame({ nightMode: 'auto', houseRuleDefense: seed % 3 === 0, tieRule: seed % 2 ? 'revote' : 'scapegoat', revealRolesOnDeath: seed % 4 !== 0 });
      let now = 1_000_000;
      const ok = (a: Action, actor: Actor = GM) => {
        const r = apply(s, a, actor, now, rng);
        if (r.error) throw new Error(`${a.type}: ${r.error}`);
        s = r.state;
      };
      for (let i = 0; i < players; i++) {
        s.seats.push({ id: i + 1, name: `P${i + 1}`, bot: true, role: null, originalRole: null, alive: true, wolfSide: false });
      }
      s.nextSeatId = players + 1;
      ok({ type: 'set_deck', deck: suggestDeck(seed % 3 === 0 ? 'full' : seed % 3 === 1 ? 'advanced' : 'basic', players) });
      ok({ type: 'deal' });
      let guard = 0;
      while (s.phase !== 'end' && guard++ < 600) {
        s = runBots(s, now, rng);
        leakCheck(s);
        if (s.phase === 'night') {
          now += 9000;
          ok({ type: 'tick' });
        } else if (s.phase === 'day') {
          const d = s.day!;
          if (s.pending.length) continue; // bots resolve next loop
          if (d.vote) {
            now += 1000;
            ok({ type: 'vote_close' });
          } else if (d.stage === 'dawn') ok({ type: 'start_day' });
          else if (d.stage === 'defense') ok({ type: 'defense_end' });
          else if (d.lynchCount === 0 || (d.judgeSecondVote && d.lynchCount === 1)) ok({ type: 'vote_start', kind: 'lynch' });
          else ok({ type: 'start_night' });
        }
      }
      expect(s.phase).toBe('end');
      expect(s.winner).not.toBeNull();
      leakCheck(s);
    });
  }
});

describe('realtime pings', () => {
  it('a night action pings only the actor (plus GM), never the public channel', () => {
    const g = new Sim({ nightMode: 'auto' });
    g.dealAs(['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'elder']);
    const before = g.s;
    g.ok({ type: 'night_act', step: 'guard', data: { target: g.id('Khoa') } }, P(g.id('Hà')));
    const c = changedAudiences(before, g.s);
    expect(c.public).toBe(false);
    expect(c.seats).toEqual([g.id('Hà')]);
    // step change to a decoy/other role does not touch the public channel either
    const b2 = g.s;
    g.advance(20_000).ok({ type: 'tick' });
    const c2 = changedAudiences(b2, g.s);
    expect(c2.public).toBe(false);
    expect(c2.seats).not.toContain(g.id('Khoa'));
  });
});
