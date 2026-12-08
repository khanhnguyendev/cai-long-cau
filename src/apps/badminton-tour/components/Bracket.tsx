'use client';
/**
 * /bracket — "Sơ đồ giải": the whole tournament as on the poster (Vòng loại | Bảng xếp hạng |
 * Vòng tranh hạng), live. "Đội của tôi" highlights one team's path; ?team=t2 shares it.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import { Modal, Spinner, cx } from '@/platform/ui/ui';
import type { TournamentState } from '../engine';
import { useTournament } from '../client/useTournament';
import { LangToggle, useT } from '../client/i18n';
import { sideName, teamName, tieTitle, tiesOf } from '../client/format';
import { Bar, Panel, PlacementBoxes, RankBoxes, Stage, StageTitle, TieBox } from './Board';
import { MatchLine, Offline, Podium } from './shared';
import { NotFound } from './Overview';

const TEAM_KEY = (slug: string) => `bt-team:${slug}`;

export default function Bracket({ slug, team: teamParam }: { slug: string; team: string | null }) {
  const t = useT();
  const { state, error, stale } = useTournament(slug);
  const [team, setTeam] = useState<string | null>(teamParam);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved team after hydration
    if (!teamParam) setTeam(localStorage.getItem(TEAM_KEY(slug)));
  }, [slug, teamParam]);
  const pick = (id: string | null) => {
    setTeam(id);
    if (id) localStorage.setItem(TEAM_KEY(slug), id);
    else localStorage.removeItem(TEAM_KEY(slug));
  };

  if (error?.status === 404) return <NotFound />;
  if (!state) return <Spinner label={t('common.loading')} />;
  const valid = team && state.config.teams.some((x) => x.id === team) ? team : null;

  return (
    <Stage s={state}>
      <div className="mx-auto flex min-h-dvh max-w-[1920px] flex-col gap-[clamp(0.75rem,1.4vw,1.75rem)] p-[clamp(0.75rem,2vw,2.5rem)]">
        <StageTitle
          s={state}
          right={
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-full border border-[var(--bp)]/30 bg-white/80 py-1 pl-3 pr-1 text-sm font-semibold text-[var(--bp)]">
                {t('bracket.myTeam')}
                <select className="rounded-full bg-transparent px-2 py-0.5 font-bold" value={valid ?? ''} onChange={(e) => pick(e.target.value || null)} aria-label={t('bracket.pickTeam')}>
                  <option value="">{t('bracket.none')}</option>
                  {state.config.teams.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <Link href={`/badminton-tour/t/${slug}/screen`} className="inline-flex items-center gap-1 rounded-full border border-[var(--bp)]/30 bg-white/70 px-3 py-1 text-sm font-semibold text-[var(--bp)] hover:bg-white">
                <MonitorPlay size={14} aria-hidden /> {t('nav.screen')}
              </Link>
              <LangToggle className="rounded-full px-3 py-1 text-sm font-semibold text-[var(--bp)]/70 hover:bg-white/60" />
            </div>
          }
        />
        {valid && <MyTeam key={valid} s={state} team={valid} />}
        <BracketBoard s={state} highlight={valid} />
      </div>
      <Offline show={stale} />
    </Stage>
  );
}

/** The three poster columns; also shown by /screen?rotate. */
export function BracketBoard({ s, highlight }: { s: TournamentState; highlight: string | null }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const league = s.stages.filter((st) => st.type === 'round_robin' || st.type === 'groups');
  const finals = s.stages.filter((st) => st.type === 'placement' || st.type === 'knockout');
  const tie = open ? s.ties[open] : null;
  return (
    <div className="grid gap-[clamp(0.75rem,1.4vw,1.75rem)] lg:grid-cols-[2.1fr_0.9fr_1fr]">
      <div className="space-y-3">
        {league.map((st) => (
          <div key={st.id} className="space-y-3">
            <Bar>{st.name}</Bar>
            {st.rounds.map((r) => (
              <div key={`${r.groupId}-${r.round}`} className={cx('grid gap-3', r.tieIds.length > 1 && 'md:grid-cols-2')}>
                {r.tieIds.map((id) => (
                  <TieBox key={id} s={s} tie={s.ties[id]} highlight={highlight} onOpen={setOpen} />
                ))}
              </div>
            ))}
          </div>
        ))}
        {league.length > 0 && <ResultsGrid s={s} highlight={highlight} />}
      </div>
      <div className="space-y-3">
        <Bar>{t('hub.standings')}</Bar>
        <Panel>
          <RankBoxes s={s} highlight={highlight} />
        </Panel>
      </div>
      <div className="space-y-3">
        <Bar>{finals[0]?.name ?? t('bracket.podium')}</Bar>
        <Panel className="space-y-4">
          <PlacementBoxes s={s} highlight={highlight} />
          {s.podium.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-bold uppercase text-[var(--bp)]">{t('bracket.podium')}</p>
              {/* The end: places turn over one by one, as on the Ma Sói TV. */}
              <Podium s={s} className="tv-flip" />
            </div>
          )}
        </Panel>
      </div>
      <Modal open={!!tie} onClose={() => setOpen(null)} title={tie ? `${tieTitle(s, tie, t)} · ${sideName(s, tie, 'home', t)} ${t('common.vs')} ${sideName(s, tie, 'away', t)}` : ''}>
        {tie && (
          <ul className="divide-y divide-line">
            {tie.matchIds.map((id) => (
              <MatchLine key={id} s={s} m={s.matches[id]} />
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

/** Team × team grid of round-robin results ("who has played whom"). */
function ResultsGrid({ s, highlight }: { s: TournamentState; highlight: string | null }) {
  const t = useT();
  const stages = s.stages.filter((st) => st.type === 'round_robin' || st.type === 'groups');
  return (
    <>
      {stages.flatMap((st) =>
        st.tables.map((tb) => {
          const teams = tb.rows.map((r) => r.team).sort((a, b) => s.config.teams.findIndex((x) => x.id === a) - s.config.teams.findIndex((x) => x.id === b));
          const cell = (a: string, b: string) => {
            const tie = Object.values(s.ties).find((x) => x.stageId === st.id && ((x.home === a && x.away === b) || (x.home === b && x.away === a)));
            if (!tie || tie.status === 'scheduled' || tie.status === 'pending') return '';
            const mine = tie.home === a ? tie.score.home : tie.score.away;
            const theirs = tie.home === a ? tie.score.away : tie.score.home;
            return `${mine}–${theirs}${tie.status === 'live' ? '*' : ''}`;
          };
          return (
            <Panel key={`${st.id}-${tb.groupId}`}>
              <p className="mb-2 text-[clamp(0.7rem,0.85vw,0.95rem)] font-bold uppercase text-[var(--bp)]">
                {t('bracket.results')}
                {tb.name ? ` · ${tb.name}` : ''}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-center text-[clamp(0.72rem,0.85vw,0.95rem)]">
                  <thead>
                    <tr>
                      <th />
                      {teams.map((b) => (
                        <th key={b} className="px-1 py-1 font-bold text-[var(--bp)]">
                          {teamName(s, b)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {teams.map((a) => (
                      <tr key={a} className={cx(highlight === a && 'bg-[var(--ba)]/20')}>
                        <th className="whitespace-nowrap px-2 py-1 text-left font-bold text-[var(--bp)]">{teamName(s, a)}</th>
                        {teams.map((b) => (
                          <td key={b} className={cx('border border-[var(--bp)]/10 px-1 py-1 font-semibold', a === b && 'bg-[var(--bp)]/10')}>
                            {a === b ? '' : cell(a, b)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          );
        }),
      )}
    </>
  );
}

function rankOf(s: TournamentState, team: string) {
  for (const st of s.stages)
    for (const tb of st.tables) {
      const r = tb.rows.find((x) => x.team === team);
      if (r) return { rank: r.rank, provisional: tb.provisional };
    }
  return null;
}

/** Pinned summary of the chosen team: rank now and its next tie. */
function MyTeam({ s, team }: { s: TournamentState; team: string }) {
  const t = useT();
  const rank = rankOf(s, team);
  const place = s.podium.find((p) => p.team === team);
  const next = tiesOf(s, team).find((x) => x.status !== 'done');
  return (
    <div className="tv-focus sticky top-2 z-10 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border-[3px] border-[var(--ba)] bg-[var(--bp)] px-4 py-2 text-white shadow-lg">
      <span className="text-lg font-extrabold uppercase">{teamName(s, team)}</span>
      {place ? (
        <span className="font-semibold text-[var(--ba)]">{t('bracket.place', { n: place.place })}</span>
      ) : (
        rank && (
          <span>
            {t('bracket.yourRank')}: <b className="text-[var(--ba)]">#{rank.rank}</b>
            {rank.provisional && <span className="ml-1 text-white/70">({t('table.provisional')})</span>}
          </span>
        )
      )}
      {next && (
        <span className="min-w-0 truncate">
          {t('bracket.yourNext')}: <b>{tieTitle(s, next, t)}</b> · {sideName(s, next, 'home', t)} {t('common.vs')} {sideName(s, next, 'away', t)}
        </span>
      )}
    </div>
  );
}
