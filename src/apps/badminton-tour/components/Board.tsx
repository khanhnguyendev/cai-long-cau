'use client';
/**
 * Poster-styled pieces shared by the audience screens (/screen and /bracket): a sky stage in
 * the tournament's own branding colours (config.meta.branding), navy section bars, gold accents.
 */
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/platform/ui/ui';
import type { MatchView, TieView, TournamentState } from '../engine';
import { useT } from '../client/i18n';
import { courtName, players, sideName, teamName, tieTitle } from '../client/format';

export function Stage({ s, children, className }: { s: TournamentState; children: ReactNode; className?: string }) {
  const b = s.config.meta.branding;
  const style = {
    '--bp': b.primary,
    '--ba': b.accent,
    backgroundImage: b.background ? `linear-gradient(rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.55)), url(${b.background})` : 'linear-gradient(180deg, #eef6fd 0%, #d6e9f8 55%, #bcd9f1 100%)',
  } as CSSProperties;
  return (
    <div className={cx('min-h-dvh bg-cover bg-center text-[#0b1f3f]', className)} style={style}>
      {children}
    </div>
  );
}

export function StageTitle({ s, right }: { s: TournamentState; right?: ReactNode }) {
  const m = s.config.meta;
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-2 border-[var(--ba)] pb-3">
      <div className="min-w-0">
        <h1 className="font-title text-[clamp(1.5rem,3.2vw,3.25rem)] font-extrabold uppercase leading-none tracking-tight text-[var(--bp)]">{m.name}</h1>
        <p className="mt-1.5 text-[clamp(0.75rem,1.1vw,1.15rem)] font-semibold uppercase tracking-wide text-[var(--bp)]/80">
          {[m.tagline, new Date(m.date + 'T00:00:00').toLocaleDateString('vi-VN'), m.venue].filter(Boolean).join('  •  ')}
        </p>
      </div>
      {right}
    </header>
  );
}

export function Bar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-[var(--bp)] px-4 py-2 text-center text-[clamp(0.8rem,1vw,1.05rem)] font-bold uppercase tracking-wide text-white shadow-md', className)}>{children}</div>;
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-2xl border-2 border-[var(--bp)]/25 bg-white/80 p-3 shadow-sm backdrop-blur-sm', className)}>{children}</section>;
}

/** One tie as on the poster: header "LƯỢT 1 | TEAM 1 vs TEAM 2", then one row per match. */
export function TieBox({ s, tie, highlight, onOpen }: { s: TournamentState; tie: TieView; highlight?: string | null; onOpen?: (id: string) => void }) {
  const t = useT();
  const mine = !!highlight && (tie.home === highlight || tie.away === highlight);
  const dim = !!highlight && !mine;
  const known = !!tie.home && !!tie.away;
  return (
    <Panel className={cx('transition-opacity', mine && 'ring-4 ring-[var(--ba)]', dim && 'opacity-45')}>
      <button type="button" onClick={() => onOpen?.(tie.id)} className="flex w-full items-center justify-between gap-2 border-b border-[var(--ba)]/60 pb-1.5 text-left">
        <span className="truncate text-[clamp(0.7rem,0.85vw,0.95rem)] font-bold uppercase text-[var(--bp)]">
          {tieTitle(s, tie, t)} <span className="text-[var(--bp)]/50">|</span> {sideName(s, tie, 'home', t)} <span className="font-medium normal-case">{t('common.vs')}</span> {sideName(s, tie, 'away', t)}
        </span>
        {known && tie.status !== 'scheduled' && (
          <span className={cx('shrink-0 rounded-md px-1.5 text-[clamp(0.8rem,1vw,1.1rem)] font-extrabold', tie.status === 'live' ? 'bg-red-600 text-white' : 'bg-[var(--bp)] text-white')}>
            {tie.score.home}–{tie.score.away}
          </span>
        )}
      </button>
      <ul className="mt-1.5 space-y-1">
        {tie.matchIds.map((id) => (
          <MatchRow key={id} s={s} m={s.matches[id]} known={known} />
        ))}
      </ul>
      {tie.court && <p className="mt-1 text-right text-[0.65rem] font-semibold uppercase text-[var(--bp)]/50">{courtName(s, tie.court)}</p>}
    </Panel>
  );
}

function MatchRow({ s, m, known }: { s: TournamentState; m: MatchView; known: boolean }) {
  void s;
  const score = m.status === 'live' || m.status === 'done' ? m.games.map((g) => `${g.home}–${g.away}`).join(' ') : null;
  return (
    <li className={cx('grid grid-cols-[2.2rem_1fr_auto_1fr] items-center gap-1.5 text-[clamp(0.68rem,0.82vw,0.92rem)]', m.status === 'skipped' && 'opacity-40')}>
      <span className="rounded-md bg-[var(--bp)] py-0.5 text-center text-[0.7rem] font-bold text-white">{m.code}</span>
      <span className={cx('truncate rounded-md border border-[var(--bp)]/25 bg-white px-1.5 py-0.5', m.winner === 'home' && 'border-[var(--ba)] font-bold')}>{known ? players(m, 'home') : '—'}</span>
      <span className={cx('min-w-[3.2rem] text-center font-bold', m.status === 'live' ? 'text-red-600' : 'text-[var(--bp)]')}>
        {score ?? (m.status === 'skipped' ? '–' : '')}
      </span>
      <span className={cx('truncate rounded-md border border-[var(--bp)]/25 bg-white px-1.5 py-0.5', m.winner === 'away' && 'border-[var(--ba)] font-bold')}>{known ? players(m, 'away') : '—'}</span>
    </li>
  );
}

/** "HẠNG 1 • Team 2" boxes like the poster's middle column. */
export function RankBoxes({ s, highlight }: { s: TournamentState; highlight?: string | null }) {
  const t = useT();
  return (
    <div className="space-y-4">
      {s.stages
        .filter((st) => st.tables.length)
        .map((st) =>
          st.tables.map((tb) => (
            <div key={`${st.id}-${tb.groupId}`}>
              <p className="mb-2 flex items-center justify-between text-[clamp(0.7rem,0.85vw,0.95rem)] font-bold uppercase text-[var(--bp)]">
                <span>{tb.name ?? st.name}</span>
                <span className={cx('rounded-full px-2 py-0.5 text-[0.65rem]', tb.provisional ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                  {tb.provisional ? t('table.provisional') : t('table.final')}
                </span>
              </p>
              <ol className="space-y-2">
                {tb.rows.map((r) => {
                  const shown = st.started || !tb.provisional;
                  const mine = highlight === r.team;
                  return (
                    <li key={r.team} className={cx('flex items-center gap-2 rounded-xl border-2 bg-white px-3 py-2 shadow-sm', mine ? 'border-[var(--ba)] ring-2 ring-[var(--ba)]/40' : 'border-[var(--ba)]/60', highlight && !mine && 'opacity-50')}>
                      <span className="text-[clamp(0.7rem,0.85vw,0.95rem)] font-bold uppercase text-[var(--bp)]">
                        {t('bracket.place', { n: r.rank })}
                      </span>
                      <span className="text-[var(--bp)]/40">•</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{shown ? teamName(s, r.team) : '___'}</span>
                      {shown && (
                        <span className="text-[0.75rem] font-semibold text-[var(--bp)]/70">
                          {r.points}{t('table.ptsShort')} · {r.matchesWon}–{r.matchesLost}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )),
        )}
    </div>
  );
}

/** Ties that award places (placement pairs, knockout rounds), poster's right column. */
export function PlacementBoxes({ s, highlight }: { s: TournamentState; highlight?: string | null }) {
  const t = useT();
  const stages = s.stages.filter((st) => st.type === 'placement' || st.type === 'knockout');
  return (
    <div className="space-y-4">
      {stages.map((st) => (
        <div key={st.id} className="space-y-3">
          {st.rounds.map((r) => (
            <div key={r.round} className="space-y-3">
              {r.tieIds.map((id) => {
                const tie = s.ties[id];
                const mine = !!highlight && (tie.home === highlight || tie.away === highlight);
                const final = tie.places?.[0] === 1;
                return (
                  <div
                    key={id}
                    className={cx(
                      'rounded-2xl border-[3px] border-[var(--ba)] p-3 text-center shadow-md',
                      final ? 'bg-[var(--bp)] text-white' : 'bg-white text-[var(--bp)]',
                      mine && 'ring-4 ring-[var(--ba)]/60',
                      highlight && !mine && 'opacity-50',
                    )}
                  >
                    <p className={cx('text-[clamp(0.75rem,1vw,1.15rem)] font-extrabold uppercase', final ? 'text-[var(--ba)]' : 'text-[var(--bp)]')}>{tieTitle(s, tie, t)}</p>
                    {/* Remounts when the stage before fills the slot in, so the teams come into focus. */}
                    <p key={`${tie.home}-${tie.away}`} className="tv-focus mt-2 text-[clamp(0.95rem,1.4vw,1.6rem)] font-extrabold uppercase leading-tight">
                      <span className={cx(tie.winner === 'away' && 'opacity-60')}>{sideName(s, tie, 'home', t)}</span>
                      <span className="mx-2 font-bold opacity-80">{tie.home && tie.away && tie.status !== 'scheduled' ? `${tie.score.home}–${tie.score.away}` : t('common.vs')}</span>
                      <span className={cx(tie.winner === 'home' && 'opacity-60')}>{sideName(s, tie, 'away', t)}</span>
                    </p>
                    {tie.status === 'live' && <p className="mt-1 text-xs font-bold uppercase text-red-500">● {t('tie.live')}</p>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
