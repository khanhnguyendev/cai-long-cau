import { describe, expect, it } from 'vitest';
import { parseConfig, type TournamentConfigInput } from '../config';
import { PRESETS, presetConfig } from '../presets';
import { allTiesDone } from '../tournament';
import { Sim, rng } from './helpers';

describe('presets and config validation', () => {
  it.each(PRESETS.map((p) => [p.id]))('preset %s is a valid config', (id) => {
    expect(parseConfig(presetConfig(id)).ok).toBe(true);
  });

  it('readable path-based errors (vi and en)', () => {
    const cfg = presetConfig('cai-long-cau-2026')! as TournamentConfigInput & { teams: { players: Record<string, string> }[] };
    delete cfg.teams[2].players.D;
    cfg.tieFormats.team3.matches[1].scoring = 'nope';
    const r = parseConfig(cfg, 'en');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const paths = r.issues.map((i) => i.path);
    expect(paths).toContain('tieFormats.team3.matches.1.scoring');
    expect(paths).toContain('teams.2.players.D');
    const vi = parseConfig({ ...cfg, schemaVersion: 2 }, 'vi');
    expect(!vi.ok && vi.issues.find((i) => i.path === 'schemaVersion')!.message).toMatch(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i);
  });

  it('manual schedule must cover every pairing exactly once', () => {
    const cfg = presetConfig('cai-long-cau-2026')!;
    (cfg.stages[0] as { schedule: { rounds: unknown[] } }).schedule.rounds.pop();
    const r = parseConfig(cfg, 'en');
    expect(!r.ok && r.issues.some((i) => i.message.includes('cover 4 of 6'))).toBe(true);
  });
});

describe('reference tournament end to end', () => {
  it('round robin → standings → placement ties fill in → podium', () => {
    const s = new Sim('cai-long-cau-2026');
    expect(s.state.status).toBe('setup');
    expect(s.state.ties['final:p12'].status).toBe('pending');
    expect(s.state.courts.map((c) => c.next)).toEqual(['rr:r1:t1-t2:AB', 'rr:r1:t3-t4:AB']);

    // Lượt 1 played point by point on both courts at once
    s.ok({ type: 'match_started', matchId: 'rr:r1:t1-t2:AB' }).ok({ type: 'match_started', matchId: 'rr:r1:t3-t4:AB', firstServer: 'away' });
    expect(s.state.live).toEqual(['rr:r1:t1-t2:AB', 'rr:r1:t3-t4:AB']);
    s.game('rr:r1:t1-t2:AB', 25, 20).game('rr:r1:t3-t4:AB', 30, 29);
    expect(s.state.matches['rr:r1:t3-t4:AB'].games).toEqual([{ home: 30, away: 29 }]);
    expect(s.state.courts[0].next).toBe('rr:r1:t1-t2:DE');
    s.game('rr:r1:t1-t2:DE', 25, 23).game('rr:r1:t1-t2:AC', 22, 25);
    // dead rubbers are played: the tie was decided at 2–0 but is done only after AC
    expect(s.state.ties['rr:r1:t1-t2']).toMatchObject({ status: 'done', winner: 'home', score: { home: 2, away: 1 } });
    // AB was played point by point; quick entry for DE and AC
    s.result('rr:r1:t3-t4:DE', [[25, 18]]).result('rr:r1:t3-t4:AC', [[25, 21]]);
    expect(s.state.ties['rr:r1:t3-t4']).toMatchObject({ status: 'done', score: { home: 3, away: 0 } });

    // Lượt 2 and 3 by quick entry: t1 wins all, t2 beats t4, t3 beats t2, t4 beats ... (see table)
    s.tie('rr:r2:t1-t3', [[25, 20], [25, 22], [20, 25]]); // t1 2–1
    s.tie('rr:r2:t2-t4', [[25, 10], [25, 12], [25, 14]]); // t2 3–0
    s.tie('rr:r3:t1-t4', [[25, 23], [23, 25], [25, 23]]); // t1 2–1
    expect(s.state.stages[0].tables[0].provisional).toBe(true);
    expect(s.state.ties['final:p12'].home).toBeNull();
    s.tie('rr:r3:t2-t3', [[25, 21], [21, 25], [26, 24]]); // t2 2–1

    // t1 3 pts; t2 2 (lost to t1, beat t4, t3); t3 1 (beat t4); t4 0
    expect(s.rank('rr')).toEqual(['t1', 't2', 't3', 't4']);
    expect(s.state.stages[0].complete).toBe(true);
    expect(s.state.ties['final:p12']).toMatchObject({ home: 't1', away: 't2', status: 'scheduled' });
    expect(s.state.ties['final:p34']).toMatchObject({ home: 't3', away: 't4' });
    expect(s.state.matches['final:p12:AB'].home!.players).toEqual(['VĐV 1A', 'VĐV 1B']);

    s.tie('final:p12', [[23, 25], [25, 20], [19, 25]]); // t2 champion
    s.tie('final:p34', [[25, 15], [25, 16], [25, 17]]);
    expect(allTiesDone(s.state)).toBe(true);
    expect(s.state.podium).toEqual([
      { place: 1, team: 't2' },
      { place: 2, team: 't1' },
      { place: 3, team: 't3' },
      { place: 4, team: 't4' },
    ]);
    s.ok({ type: 'tournament_finished' }, 'admin');
    expect(s.state.status).toBe('finished');
    expect(s.try({ type: 'point', matchId: 'final:p12:AB', side: 'home' })).toBe('tournament_finished');
  });

  it('randomized full simulations always reach a consistent podium', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed);
      const s = new Sim('cai-long-cau-2026');
      const playAll = () => {
        for (const tid of s.state.order) {
          const t = s.state.ties[tid];
          if (t.status === 'pending' || t.status === 'done') continue;
          for (const m of t.matchIds) {
            const lose = Math.floor(r() * 24);
            const close = r() < 0.15;
            const [w, l] = close ? [30, 29] : [25, lose];
            if (r() < 0.5) s.game(m, w, l);
            else s.game(m, l, w);
          }
        }
      };
      playAll(); // round robin
      playAll(); // placement (teams known now), unless a manual decision is needed
      const table = s.state.stages[0].tables[0];
      for (const g of table.unresolved) if (g.length > 1) s.ok({ type: 'rank_decided', stageId: 'rr', order: g }, 'admin');
      playAll();
      expect(allTiesDone(s.state), `seed ${seed}`).toBe(true);
      expect(s.state.podium.map((p) => p.place)).toEqual([1, 2, 3, 4]);
      expect(new Set(s.state.podium.map((p) => p.team)).size).toBe(4);
      const rows = s.state.stages[0].tables[0].rows;
      expect(rows.reduce((n, x) => n + x.points, 0)).toBe(6);
      expect(rows.reduce((n, x) => n + x.matchesWon, 0)).toBe(18);
    }
  });
});

describe('scoring through events', () => {
  it('undo removes the last point, and can reopen a finished match', () => {
    const s = new Sim('cai-long-cau-2026');
    const m = 'rr:r1:t1-t2:AB';
    s.points(m, 'hha');
    s.ok({ type: 'undo', matchId: m });
    expect(s.state.matches[m].games[0]).toEqual({ home: 2, away: 0 });
    s.points(m, 'a'.repeat(25)); // 2–25
    expect(s.state.matches[m]).toMatchObject({ status: 'done', winner: 'away' });
    expect(s.try({ type: 'point', matchId: m, side: 'home' })).toBe('match_over');
    s.ok({ type: 'undo', matchId: m });
    expect(s.state.matches[m].status).toBe('live');
  });

  it('"−" takes back one side\'s latest point in the current game, even if it was not the last rally', () => {
    const s = new Sim('cai-long-cau-2026');
    const m = 'rr:r1:t1-t2:AB';
    expect(s.try({ type: 'point_removed', matchId: m, side: 'home' })).toBe('nothing_to_undo');
    s.points(m, 'hhaa');
    s.ok({ type: 'point_removed', matchId: m, side: 'home' });
    expect(s.state.matches[m]).toMatchObject({ games: [{ home: 1, away: 2 }], server: 'away' });
    s.ok({ type: 'point_removed', matchId: m, side: 'home' });
    expect(s.state.matches[m].canRemove).toEqual({ home: false, away: true });
    expect(s.try({ type: 'point_removed', matchId: m, side: 'home' })).toBe('nothing_to_undo');
    // Reopens a match the last point ended.
    s.points(m, 'a'.repeat(23));
    expect(s.state.matches[m].status).toBe('done');
    s.ok({ type: 'point_removed', matchId: m, side: 'away' });
    expect(s.state.matches[m]).toMatchObject({ status: 'live', games: [{ home: 0, away: 24 }] });
  });

  it('"−" works on the current game of a best-of-3, or reopens the one just finished', () => {
    const s = new Sim('standard-bo3-21');
    const m = Object.values(s.state.matches).find((x) => x.home && x.away)!.id;
    s.game(m, 21, 15).points(m, 'a');
    expect(s.state.matches[m].canRemove).toEqual({ home: false, away: true });
    expect(s.try({ type: 'point_removed', matchId: m, side: 'home' })).toBe('nothing_to_undo');
    s.ok({ type: 'point_removed', matchId: m, side: 'away' });
    expect(s.state.matches[m].games).toEqual([{ home: 21, away: 15 }, { home: 0, away: 0 }]);
    expect(s.state.matches[m].canRemove).toEqual({ home: true, away: true });
    s.ok({ type: 'point_removed', matchId: m, side: 'home' });
    expect(s.state.matches[m]).toMatchObject({ status: 'live', games: [{ home: 20, away: 15 }], gamesWon: { home: 0, away: 0 } });
  });

  it('referees cannot quick-enter, reset or regenerate; admins can correct with a reason', () => {
    const s = new Sim('cai-long-cau-2026');
    const m = 'rr:r1:t1-t2:AB';
    expect(s.try({ type: 'match_result_set', matchId: m, games: [{ home: 25, away: 3 }] }, 'referee')).toBe('forbidden');
    s.game(m, 25, 3);
    expect(s.try({ type: 'match_reset', matchId: m, reason: 'x' }, 'referee')).toBe('forbidden');
    s.ok({ type: 'match_result_set', matchId: m, games: [{ home: 25, away: 13 }], reason: 'nhập nhầm' }, 'admin');
    expect(s.state.matches[m]).toMatchObject({ endedBy: 'result', games: [{ home: 25, away: 13 }] });
    expect(s.try({ type: 'match_result_set', matchId: m, games: [{ home: 25, away: 24 }] }, 'admin')).toBe('result_invalid_game');
    s.ok({ type: 'match_reset', matchId: m, reason: 'đánh lại' }, 'admin');
    expect(s.state.matches[m].status).toBe('scheduled');
  });

  it('walkover and retirement', () => {
    const s = new Sim('cai-long-cau-2026');
    s.ok({ type: 'walkover', matchId: 'rr:r1:t1-t2:AB', winner: 'away' });
    expect(s.state.matches['rr:r1:t1-t2:AB']).toMatchObject({ winner: 'away', endedBy: 'walkover', games: [{ home: 0, away: 25 }] });
    s.points('rr:r1:t1-t2:DE', 'hhhaa').ok({ type: 'retire', matchId: 'rr:r1:t1-t2:DE', side: 'away' });
    expect(s.state.matches['rr:r1:t1-t2:DE']).toMatchObject({ winner: 'home', endedBy: 'retired' });
    s.ok({ type: 'undo', matchId: 'rr:r1:t1-t2:DE' });
    expect(s.state.matches['rr:r1:t1-t2:DE'].status).toBe('live');
  });

  it('placement ties cannot be scored before their teams are known', () => {
    const s = new Sim('cai-long-cau-2026');
    expect(s.try({ type: 'point', matchId: 'final:p12:AB', side: 'home' })).toBe('teams_not_known');
  });
});

describe('config lock and regenerate', () => {
  it('locks once play starts; a regenerate keeps results and applies the new rules', () => {
    const s = new Sim('cai-long-cau-2026');
    s.game('rr:r1:t1-t2:AB', 25, 20);
    const cfg = presetConfig('cai-long-cau-2026')!;
    cfg.teams[0].name = 'Rồng Xanh';
    expect(s.try({ type: 'config_set', config: cfg }, 'admin')).toBe('config_locked');
    s.ok({ type: 'config_set', config: cfg, regenerate: true }, 'admin');
    expect(s.state.matches['rr:r1:t1-t2:AB']).toMatchObject({ status: 'done', games: [{ home: 25, away: 20 }] });
    expect(s.state.config.teams[0].name).toBe('Rồng Xanh');
  });

  it('a regenerate that drops a tie reports its results as orphans', () => {
    const s = new Sim('cai-long-cau-2026');
    s.game('rr:r1:t3-t4:AB', 25, 20);
    const cfg = presetConfig('cai-long-cau-2026')!;
    const rr = cfg.stages[0] as { schedule: { rounds: [string, string][][] } };
    rr.schedule.rounds = [
      [['t1', 't2'], ['t4', 't3']],
      [['t1', 't3'], ['t2', 't4']],
      [['t1', 't4'], ['t2', 't3']],
    ];
    s.ok({ type: 'config_set', config: cfg, regenerate: true }, 'admin');
    expect(s.state.orphans).toEqual(['rr:r1:t3-t4:AB']);
  });
});

describe('the three rule changes, by config only', () => {
  it('1. 21 points best of 3', () => {
    const cfg = presetConfig('cai-long-cau-2026')!;
    cfg.scoring.rally25 = { bestOf: 3, pointsToWin: 21, winBy: 2, cap: 30, changeEndsAt: 11 };
    const s = new Sim(cfg);
    const m = 'rr:r1:t1-t2:AB';
    s.game(m, 21, 15);
    expect(s.state.matches[m]).toMatchObject({ status: 'live', gamesWon: { home: 1, away: 0 } });
    s.game(m, 21, 19);
    expect(s.state.matches[m]).toMatchObject({ status: 'done', winner: 'home', gamesWon: { home: 2, away: 0 } });
  });

  it('2. six teams in two groups, then crossed semifinals, final and third place', () => {
    const s = new Sim('groups-6-semis');
    const groups = s.state.stages[0];
    expect(groups.tables.map((t) => t.groupId)).toEqual(['a', 'b']);
    const win = (tid: string, home: boolean) => {
      for (const m of s.state.ties[tid].matchIds) if (s.state.matches[m].status === 'scheduled') s.result(m, home ? [[21, 10], [21, 10]] : [[10, 21], [10, 21]]);
    };
    // group a: t1 > t2 > t3 ; group b: t4 > t5 > t6
    for (const tid of groups.rounds.flatMap((r) => r.tieIds)) {
      const t = s.state.ties[tid];
      const order = ['t1', 't2', 't3', 't4', 't5', 't6'];
      win(tid, order.indexOf(t.home!) < order.indexOf(t.away!));
    }
    expect(s.rank('groups', 'a')).toEqual(['t1', 't2', 't3']);
    expect(s.rank('groups', 'b')).toEqual(['t4', 't5', 't6']);
    expect(s.state.ties['ko:k1:1']).toMatchObject({ home: 't1', away: 't5' });
    expect(s.state.ties['ko:k1:2']).toMatchObject({ home: 't4', away: 't2' });
    // 5-match tie, stops at 3 wins
    win('ko:k1:1', true);
    expect(s.state.ties['ko:k1:1']).toMatchObject({ status: 'done', score: { home: 3, away: 0 } });
    expect(s.state.matches['ko:k1:1:XD'].status).toBe('skipped');
    win('ko:k1:2', false);
    expect(s.state.ties['ko:k2:1']).toMatchObject({ home: 't1', away: 't2' });
    expect(s.state.ties['ko:third']).toMatchObject({ home: 't5', away: 't4' });
    win('ko:k2:1', false);
    win('ko:third', true);
    expect(s.state.podium).toEqual([
      { place: 1, team: 't2' },
      { place: 2, team: 't1' },
      { place: 3, team: 't5' },
      { place: 4, team: 't4' },
    ]);
  });

  it('3. five matches per tie including mixed doubles, with captain-picked lineups', () => {
    const cfg = presetConfig('groups-6-semis')!;
    cfg.tieFormats.mixed5.matches[4] = { code: 'XD', discipline: 'XD', lineup: { pick: 'captain', players: 2 }, scoring: 'bo3_21' };
    const s = new Sim(cfg);
    const tid = s.state.stages[0].rounds[0].tieIds[0];
    const xd = `${tid}:XD`;
    expect(s.state.ties[tid].matchIds).toHaveLength(5);
    expect(s.state.matches[xd]).toMatchObject({ discipline: 'XD', needsLineup: true });
    expect(s.try({ type: 'point', matchId: xd, side: 'home' })).toBe('needs_lineup');
    s.ok({ type: 'lineup_set', matchId: xd, side: 'home', slots: ['M1', 'W2'] }, 'admin').ok({ type: 'lineup_set', matchId: xd, side: 'away', slots: ['M2', 'W1'] }, 'admin');
    const t = s.state.ties[tid];
    expect(s.state.matches[xd].home!.players).toEqual([`VĐV ${t.home!.slice(1)}M1`, `VĐV ${t.home!.slice(1)}W2`]);
    s.points(xd, 'h');
    expect(s.state.matches[xd].status).toBe('live');
  });

  it('individual event: a tie of one match, single elimination', () => {
    const s = new Sim('singles-knockout-8');
    for (let r = 0; r < 3; r++) {
      for (const tid of s.state.order) if (s.state.ties[tid].status === 'scheduled') s.result(`${tid}:MS`, [[21, 9], [21, 9]]);
    }
    expect(s.state.podium.slice(0, 2)).toEqual([
      { place: 1, team: 't1' },
      { place: 2, team: 't3' },
    ]);
  });
});
