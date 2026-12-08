'use client';
/**
 * /screen — live scores for the audience: TV, iPad or phones. Every match being played right
 * now gets its own card (one per court), updating on every point through Realtime.
 * `?rotate=20` alternates with the bracket every 20 s, but never while points are coming in.
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Network, Trophy, WifiOff } from 'lucide-react';
import { Spinner, cx } from '@/platform/ui/ui';
import type { CourtView, MatchView, TournamentState } from '../engine';
import { useTournament } from '../client/useTournament';
import { useT } from '../client/i18n';
import { currentGame, players, sideName, teamName, tieTitle } from '../client/format';
import { Bar, PlacementBoxes, RankBoxes, Stage, StageTitle } from './Board';
import { BracketBoard } from './Bracket';
import { NotFound } from './Overview';

const HOLD_AFTER_POINT_MS = 15_000;

export default function LiveScreen({ slug, rotate }: { slug: string; rotate: number | null }) {
  const t = useT();
  const { view, state, error, stale, connected } = useTournament(slug);
  const [showBracket, setShowBracket] = useState(false);
  const lastChange = useRef(0);
  const lastV = useRef(0);

  useEffect(() => {
    if (view && view.v !== lastV.current) {
      lastV.current = view.v;
      lastChange.current = Date.now();
    }
  }, [view]);

  useEffect(() => {
    if (!rotate) return;
    const id = setInterval(() => {
      const busy = (state?.live.length ?? 0) > 0 && Date.now() - lastChange.current < HOLD_AFTER_POINT_MS;
      setShowBracket((b) => (busy ? false : !b));
    }, rotate * 1000);
    return () => clearInterval(id);
  }, [rotate, state?.live.length]);

  if (error?.status === 404) return <NotFound />;
  if (!state) return <Spinner label={t('common.loading')} />;

  const status = (
    <div className="flex items-center gap-3">
      {state.live.length > 0 && (
        <span className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-[clamp(0.75rem,1vw,1.1rem)] font-bold uppercase text-white">
          <span className="tv-live-dot size-2.5 rounded-full bg-white" aria-hidden /> {t('screen.live')}
        </span>
      )}
      {(stale || !connected) && (
        <span title={t('common.offline')} className={cx('inline-flex items-center gap-1 text-xs font-semibold', stale ? 'text-red-600' : 'text-[var(--bp)]/50')}>
          <WifiOff size={14} aria-hidden /> {stale ? t('common.offline') : ''}
        </span>
      )}
      <Link href={`/badminton-tour/t/${slug}/bracket`} className="inline-flex items-center gap-1 rounded-full border border-[var(--bp)]/30 bg-white/70 px-3 py-1 text-sm font-semibold text-[var(--bp)] hover:bg-white">
        <Network size={14} aria-hidden /> {t('nav.bracket')}
      </Link>
    </div>
  );

  return (
    <Stage s={state}>
      <div className="mx-auto flex min-h-dvh max-w-[1920px] flex-col gap-[clamp(0.75rem,1.4vw,1.75rem)] p-[clamp(0.75rem,2vw,2.5rem)]">
        <StageTitle s={state} right={status} />
        {/* Switching boards brings the new one into focus, like a Ma Sói phase change on the TV. */}
        {showBracket ? (
          <div key="bracket" className="tv-focus">
            <BracketBoard s={state} highlight={null} />
          </div>
        ) : (
          <div key="live" className="tv-focus flex flex-col gap-[clamp(0.75rem,1.4vw,1.75rem)]">
            {state.status !== 'finished' && <Courts s={state} />}
            <div className="grid gap-[clamp(0.75rem,1.4vw,1.75rem)] lg:grid-cols-[1.4fr_1fr_1fr]">
              <Recent s={state} />
              <div className="space-y-3">
                <Bar>{t('hub.standings')}</Bar>
                <RankBoxes s={state} />
              </div>
              <div className="space-y-3">
                <Bar>{state.podium.length ? t('bracket.podium') : state.stages.find((x) => x.type === 'placement' || x.type === 'knockout')?.name ?? t('nav.bracket')}</Bar>
                {state.podium.length > 0 && <Champion s={state} />}
                <PlacementBoxes s={state} />
              </div>
            </div>
          </div>
        )}
      </div>
    </Stage>
  );
}

function Courts({ s }: { s: TournamentState }) {
  const t = useT();
  const n = s.courts.length;
  type Card = { court: CourtView | null; match: MatchView | null; next: MatchView | null };
  const cards: Card[] = s.courts.flatMap((c): Card[] =>
    c.live.length ? c.live.map((m) => ({ court: c, match: s.matches[m], next: null })) : [{ court: c, match: null, next: c.next ? s.matches[c.next] : null }],
  );
  const big = cards.length <= 2;
  return (
    <section aria-label={t('screen.live')}>
      <div className={cx('grid gap-[clamp(0.75rem,1.4vw,1.75rem)]', cards.length > 1 && 'md:grid-cols-2', cards.length > 4 && 'xl:grid-cols-3')}>
        {cards.map((c, i) => (c.match ? <LiveCard key={c.match.id} s={s} m={c.match} big={big} /> : <IdleCard key={`${c.court?.id}-${i}-${c.next?.id ?? 'free'}`} s={s} name={c.court?.name ?? ''} next={c.next} />))}
      </div>
      {n === 0 && <p className="text-center text-[var(--bp)]/60">{t('screen.noLive')}</p>}
    </section>
  );
}

function LiveCard({ s, m, big }: { s: TournamentState; m: MatchView; big: boolean }) {
  const t = useT();
  const tie = s.ties[m.tieId];
  const g = currentGame(m);
  const court = s.config.meta.courts.find((c) => c.id === m.court)?.name ?? '';
  const done = m.games.length > 1 ? m.games.slice(0, -1) : [];
  const side = (x: 'home' | 'away') => (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3">
      <div className="min-w-0">
        <p className="truncate text-[clamp(0.8rem,1.15vw,1.35rem)] font-bold uppercase tracking-wide text-[var(--ba)]">{teamName(s, tie[x])}</p>
        <p className={cx('truncate font-semibold leading-tight text-white', big ? 'text-[clamp(1.1rem,2.2vw,2.6rem)]' : 'text-[clamp(1rem,1.6vw,1.8rem)]')}>
          {m.server === x && <span className="mr-2 inline-block size-[0.55em] rounded-full bg-[var(--ba)] align-middle" aria-label={t('match.serving')} />}
          {players(m, x)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {done.map((d, i) => (
          <span key={i} className={cx('rounded-md px-1.5 text-[clamp(0.8rem,1.2vw,1.4rem)] font-bold', d[x] > d[x === 'home' ? 'away' : 'home'] ? 'bg-white/20 text-white' : 'text-white/50')}>
            {d[x]}
          </span>
        ))}
        <span
          key={g[x]}
          className={cx('tv-pop min-w-[2ch] text-right font-black leading-none text-white', big ? 'text-[clamp(3.5rem,9vw,10rem)]' : 'text-[clamp(2.75rem,6vw,6.5rem)]')}
        >
          {g[x]}
        </span>
      </div>
    </div>
  );
  const gp = m.gamePoint.home || m.gamePoint.away;
  return (
    <article data-live-match={m.id} data-court={m.court ?? ''} data-score={`${g.home}-${g.away}`} className="tv-focus overflow-hidden rounded-[28px] border-[3px] border-[var(--ba)] bg-[var(--bp)] shadow-xl">
      <div className="flex items-center justify-between gap-3 bg-black/20 px-[clamp(0.9rem,1.6vw,1.75rem)] py-2 text-white">
        <span className="truncate text-[clamp(0.75rem,1vw,1.15rem)] font-bold uppercase">
          {court} · {tieTitle(s, tie, t)} · <span className="text-[var(--ba)]">{m.code}</span> <span className="font-medium normal-case text-white/70">{t(`disc.${m.discipline}`)}</span>
        </span>
        <span className="shrink-0 text-[clamp(0.75rem,1vw,1.15rem)] font-semibold text-white/80">
          {t('screen.tieScore')} {tie.score.home}–{tie.score.away}
        </span>
      </div>
      <div className="space-y-[clamp(0.5rem,1vw,1.25rem)] px-[clamp(0.9rem,1.6vw,1.75rem)] py-[clamp(0.75rem,1.4vw,1.5rem)]">
        {side('home')}
        <div className="h-px bg-white/15" />
        {side('away')}
      </div>
      {(gp || m.changeEnds) && (
        <div className="flex gap-2 px-[clamp(0.9rem,1.6vw,1.75rem)] pb-3">
          {gp && <span className="pulse-warn rounded-full bg-[var(--ba)] px-3 py-0.5 text-sm font-bold uppercase text-[var(--bp)]">{t('match.gamePoint')}</span>}
          {m.changeEnds && <span className="rounded-full bg-white px-3 py-0.5 text-sm font-bold uppercase text-[var(--bp)]">{t('match.changeEnds')}</span>}
        </div>
      )}
    </article>
  );
}

function IdleCard({ s, name, next }: { s: TournamentState; name: string; next: MatchView | null }) {
  const t = useT();
  const tie = next ? s.ties[next.tieId] : null;
  return (
    <article className="tv-focus flex min-h-[clamp(8rem,16vw,15rem)] flex-col justify-center rounded-[28px] border-2 border-dashed border-[var(--bp)]/30 bg-white/60 p-[clamp(0.9rem,1.6vw,1.75rem)]">
      <p className="text-[clamp(0.75rem,1vw,1.15rem)] font-bold uppercase text-[var(--bp)]/70">{name}</p>
      {next && tie ? (
        <>
          <p className="mt-1 text-[clamp(0.7rem,0.9vw,1rem)] font-semibold uppercase text-[var(--bp)]/60">
            {t('screen.next')} · {tieTitle(s, tie, t)} · {next.code}
          </p>
          <p className="mt-2 text-[clamp(1rem,1.7vw,2rem)] font-bold text-[var(--bp)]">
            {sideName(s, tie, 'home', t)} <span className="font-medium opacity-60">{t('common.vs')}</span> {sideName(s, tie, 'away', t)}
          </p>
          <p className="text-[clamp(0.8rem,1.1vw,1.25rem)] text-[var(--bp)]/70">
            {players(next, 'home')} · {players(next, 'away')}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[clamp(1rem,1.7vw,2rem)] font-bold text-[var(--bp)]/50">{t('screen.courtFree')}</p>
      )}
    </article>
  );
}

function Recent({ s }: { s: TournamentState }) {
  const t = useT();
  const done = s.order
    .flatMap((id) => s.ties[id].matchIds)
    .map((id) => s.matches[id])
    .filter((m) => m.status === 'done')
    .slice(-8)
    .reverse();
  return (
    <div className="space-y-3">
      <Bar>{t('screen.recent')}</Bar>
      {done.length === 0 ? (
        <p className="rounded-2xl bg-white/60 p-4 text-center text-[var(--bp)]/60">{t('screen.noResults')}</p>
      ) : (
        <ul className="space-y-1.5">
          {done.map((m) => {
            const tie = s.ties[m.tieId];
            return (
              <li key={m.id} className="log-in grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-xl bg-white/80 px-3 py-1.5 text-[clamp(0.75rem,0.95vw,1.05rem)] shadow-sm">
                <span className="rounded-md bg-[var(--bp)] px-1.5 text-[0.7rem] font-bold text-white">{m.code}</span>
                <span className="truncate">
                  <b className={cx(m.winner !== 'home' && 'font-medium')}>{teamName(s, tie.home)}</b> <span className="text-[var(--bp)]/50">{t('common.vs')}</span>{' '}
                  <b className={cx(m.winner !== 'away' && 'font-medium')}>{teamName(s, tie.away)}</b>
                </span>
                <span className="font-bold text-[var(--bp)]">{m.endedBy === 'walkover' ? 'W.O.' : m.games.map((g) => `${g.home}–${g.away}`).join(' ')}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Champion({ s }: { s: TournamentState }) {
  const t = useT();
  const first = s.podium.find((p) => p.place === 1);
  if (!first) return null;
  return (
    <div className="tv-focus tv-shine rounded-2xl border-[3px] border-[var(--ba)] bg-[var(--bp)] p-4 text-center text-white shadow-xl">
      <Trophy className="mx-auto text-[var(--ba)]" size={40} aria-hidden />
      <p className="mt-1 text-sm font-bold uppercase text-[var(--ba)]">{t('screen.champion')}</p>
      <p className="text-[clamp(1.5rem,2.6vw,3rem)] font-black uppercase">{teamName(s, first.team)}</p>
    </div>
  );
}
