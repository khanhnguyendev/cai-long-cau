import { apply, type Action } from './game';
import { currentStep, remainingActorCards, witchVictims } from './night';
import { pick, shuffle, type Rng } from './rng';
import type { Actor, GameState } from './types';

/**
 * Demo mode: let bot seats take every decision currently waiting on them
 * (auto-night step, votes, pending decisions). Invalid moves are skipped.
 */
export function runBots(s: GameState, now: number, rng: Rng): GameState {
  let state = s;
  const tryApply = (a: Action, actor: Actor) => {
    const r = apply(state, a, actor, now, rng);
    if (!r.error && !r.warnings) state = r.state;
  };
  const bots = state.seats.filter((p) => p.bot);
  const botIds = new Set(bots.map((b) => b.id));
  const alive = () => state.seats.filter((p) => p.alive);

  // Night (auto mode)
  if (state.phase === 'night' && state.settings.nightMode === 'auto') {
    const st = currentStep(state);
    if (st && !st.done) {
      const actors = st.actors.filter((id) => botIds.has(id));
      if (st.key === 'wolves' && actors.length) {
        const preys = alive().filter((p) => !p.wolfSide);
        const target = preys.length ? pick(rng, preys).id : null;
        // humans' votes win if any; else bots agree on a random target
        const existing = Object.values(state.night!.actions.wolfVotes ?? {}).find((v) => v !== null && v !== undefined);
        for (const id of actors) tryApply({ type: 'wolf_vote', target: existing ?? target }, { kind: 'player', seat: id });
      } else if (actors.length) {
        const me = state.seats.find((p) => p.id === actors[0])!;
        const others = alive().filter((p) => p.id !== me.id);
        const any = () => (others.length ? pick(rng, others).id : null);
        let data: Record<string, unknown> = {};
        switch (st.key) {
          case 'thief':
            data = { take: state.centerCards.every((r) => ['werewolf', 'big_bad_wolf', 'cursed_father', 'white_werewolf'].includes(r)) ? 0 : null };
            break;
          case 'wolf_hound':
            data = { side: rng() < 0.5 ? 'wolf' : 'village' };
            break;
          case 'cupid': {
            const two = shuffle(rng, alive()).slice(0, 2).map((p) => p.id);
            data = { lovers: two };
            break;
          }
          case 'wild_child':
            data = { model: any() };
            break;
          case 'actor': {
            const cards = remainingActorCards(state, me);
            const card = cards[0];
            const t = others.filter((p) => p.id !== me.guardLast);
            data = { card, target: t.length ? pick(rng, t).id : undefined };
            break;
          }
          case 'guard': {
            const t = alive().filter((p) => p.id !== me.guardLast);
            data = { target: t.length ? pick(rng, t).id : null };
            break;
          }
          case 'seer':
          case 'fox':
          case 'raven':
            data = { target: any() };
            break;
          case 'cursed':
            data = { infect: false };
            break;
          case 'big_bad_wolf': {
            const w = state.night!.actions.wolves?.target;
            const t = alive().filter((p) => !p.wolfSide && p.id !== w);
            data = { target: t.length ? pick(rng, t).id : null };
            break;
          }
          case 'white_werewolf':
            data = { target: null };
            break;
          case 'witch':
            data = { heal: me.witchHeal && witchVictims(state).length && rng() < 0.5 ? witchVictims(state)[0] : null, poison: null };
            break;
          case 'piper': {
            const t = shuffle(rng, alive().filter((p) => !p.charmed && p.role !== 'piper')).slice(0, 2).map((p) => p.id);
            data = { targets: t };
            break;
          }
          default:
            break;
        }
        tryApply({ type: 'night_act', step: st.key, data }, { kind: 'player', seat: me.id });
      }
    }
  }

  // Pending decisions
  for (const pd of [...state.pending]) {
    if (!botIds.has(pd.seat)) continue;
    const others = alive().filter((p) => p.id !== pd.seat);
    if (pd.kind === 'servant_offer') tryApply({ type: 'pending_resolve', id: pd.id, accept: false }, { kind: 'player', seat: pd.seat });
    else if (pd.kind === 'scapegoat_choose') tryApply({ type: 'pending_resolve', id: pd.id, targets: [] }, { kind: 'player', seat: pd.seat });
    else if (others.length) tryApply({ type: 'pending_resolve', id: pd.id, target: pick(rng, others).id }, { kind: 'player', seat: pd.seat });
  }

  // Votes
  const v = state.day?.vote;
  if (v) {
    for (const id of v.eligible) {
      if (!botIds.has(id) || state.day!.vote!.ballots[id] !== undefined) continue;
      let target: number | 'live' | 'die';
      if (v.kind === 'confirm') target = rng() < 0.5 ? 'live' : 'die';
      else {
        const c = v.candidates.filter((x) => x !== id);
        if (!c.length) continue;
        target = pick(rng, c);
      }
      tryApply({ type: 'vote_cast', target }, { kind: 'player', seat: id });
    }
  }
  return state;
}
