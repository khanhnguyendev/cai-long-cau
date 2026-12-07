import { describe, expect, it } from 'vitest';
import { projectPublic } from '../projections';
import { GM, P, Sim } from './helpers';

describe('lobby ready state', () => {
  it('players toggle only their own seat; GM can toggle anyone', () => {
    const g = new Sim();
    const an = g.id('An');
    const binh = g.id('Bình');
    expect(projectPublic(g.s, 'screen', 0).seats.every((s) => !s.ready)).toBe(true);

    g.ok({ type: 'set_ready', ready: true }, P(an));
    // a player naming another seat still only changes their own
    g.ok({ type: 'set_ready', ready: true, seat: binh }, P(an));
    expect(g.seat('An').ready).toBe(true);
    expect(g.seat('Bình').ready).toBeFalsy();

    g.ok({ type: 'set_ready', ready: true, seat: binh }, GM);
    expect(g.seat('Bình').ready).toBe(true);
    expect(g.err({ type: 'set_ready', ready: true }, GM)).toMatch(/Chọn người chơi/);

    g.ok({ type: 'set_ready', ready: false }, P(an));
    const pub = projectPublic(g.s, 'player', 0).seats;
    expect(pub.find((s) => s.id === an)!.ready).toBe(false);
    expect(pub.find((s) => s.id === binh)!.ready).toBe(true);
  });

  it('bots are ready, only works in the lobby, resets on restart', () => {
    const g = new Sim();
    g.ok({ type: 'add_seat', name: 'Bot', bot: true });
    expect(g.seat('Bot').ready).toBe(true);
    g.ok({ type: 'set_ready', ready: true }, P(g.id('An')));

    g.dealAs(['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'hunter', 'villager', 'cupid']);
    expect(projectPublic(g.s, 'screen', 0).seats.every((s) => !s.ready)).toBe(true);
    expect(g.err({ type: 'set_ready', ready: false }, P(g.id('An')))).toMatch(/phòng chờ/);

    g.ok({ type: 'restart' });
    expect(g.seat('An').ready).toBeFalsy();
    expect(g.seat('Bot').ready).toBe(true);
  });
});
