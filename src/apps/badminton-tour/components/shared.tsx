'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, HelpCircle, Radio, Trophy, WifiOff } from 'lucide-react';
import { Modal, cx } from '@/platform/ui/ui';
import { stepsFor, type MatchView, type TableView, type TieView, type TournamentState } from '../engine';
import { LangToggle, useT } from '../client/i18n';
import { courtName, gamesText, players, sideName, teamName, tieTitle } from '../client/format';

export type Tab = 'overview' | 'screen' | 'bracket' | 'referee' | 'admin';

/** App header for the phone/desktop pages (not the TV screen). */
export function Header({ slug, title, active }: { slug?: string; title?: string; active?: Tab }) {
  const t = useT();
  const tabs: { id: Tab; href: string; label: string }[] = slug
    ? [
        { id: 'overview', href: `/badminton-tour/t/${slug}`, label: t('nav.overview') },
        { id: 'screen', href: `/badminton-tour/t/${slug}/screen`, label: t('nav.screen') },
        { id: 'bracket', href: `/badminton-tour/t/${slug}/bracket`, label: t('nav.bracket') },
        { id: 'referee', href: `/badminton-tour/t/${slug}/ref`, label: t('nav.referee') },
        { id: 'admin', href: `/badminton-tour/t/${slug}/admin`, label: t('nav.admin') },
      ]
    : [];
  return (
    <header className="mb-5">
      <div className="flex items-center justify-between gap-3">
        <Link href={slug ? '/badminton-tour' : '/'} className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted hover:bg-surface-2">
          <ArrowLeft size={16} aria-hidden /> {slug ? t('nav.all') : 'CLC'}
        </Link>
        <LangToggle />
      </div>
      {title && <h1 className="font-title mt-3 text-2xl font-bold leading-tight">{title}</h1>}
      {tabs.length > 0 && (
        <nav className="-mx-1 mt-3 flex gap-1 overflow-x-auto pb-1" aria-label="badminton-tour">
          {tabs.map((x) => (
            <Link
              key={x.id}
              href={x.href}
              aria-current={x.id === active ? 'page' : undefined}
              className={cx('whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium', x.id === active ? 'bg-primary text-on-primary' : 'text-muted hover:bg-surface-2')}
            >
              {x.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function StatusPill({ status }: { status: TieView['status'] | MatchView['status'] }) {
  const t = useT();
  const key = status === 'pending' ? 'tie.pending' : status === 'skipped' ? 'match.skipped' : (`tie.${status}` as const);
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
        status === 'live' && 'bg-danger/10 text-danger-fg',
        status === 'done' && 'bg-ok/10 text-ok',
        (status === 'scheduled' || status === 'pending' || status === 'skipped') && 'bg-surface-2 text-muted',
      )}
    >
      {status === 'live' && <Radio size={12} aria-hidden className="tv-live-dot" />}
      {t(key)}
    </span>
  );
}

export function Offline({ show }: { show: boolean }) {
  const t = useT();
  if (!show) return null;
  return (
    // Centred by flex, not translate, so the toast's drop-in animation owns the transform.
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3">
      <div role="status" className="toast-in inline-flex items-center gap-2 rounded-full bg-fg px-3 py-1.5 text-sm text-bg shadow-lg">
        <WifiOff size={14} aria-hidden /> {t('common.offline')}
      </div>
    </div>
  );
}

export function MatchLine({ m }: { s?: TournamentState; m: MatchView }) {
  const t = useT();
  const hw = m.winner === 'home';
  const aw = m.winner === 'away';
  return (
    <li className={cx('grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 py-1.5 text-sm', m.status === 'skipped' && 'opacity-50')}>
      <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-center text-xs font-bold" title={t(`disc.${m.discipline}`)}>
        {m.code}
      </span>
      <span className="min-w-0">
        <span className={cx('block truncate', hw && 'font-semibold')}>{players(m, 'home') || '—'}</span>
        <span className={cx('block truncate', aw && 'font-semibold')}>{players(m, 'away') || '—'}</span>
      </span>
      <span className="text-right">
        {m.status === 'scheduled' || m.status === 'skipped' ? (
          <StatusPill status={m.status} />
        ) : (
          <span className="font-semibold">
            {m.status === 'live' && <span className="mr-1 inline-block size-2 rounded-full bg-danger tv-live-dot align-middle" aria-hidden />}
            {gamesText(m)}
            {m.endedBy === 'walkover' && <span className="ml-1 text-xs text-muted">W.O.</span>}
            {m.endedBy === 'retired' && <span className="ml-1 text-xs text-muted">{t('match.retired')}</span>}
          </span>
        )}
      </span>
    </li>
  );
}

export function TieCard({ s, tie, highlight, defaultOpen = false }: { s: TournamentState; tie: TieView; highlight?: string | null; defaultOpen?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen);
  const mine = highlight && (tie.home === highlight || tie.away === highlight);
  const known = tie.home && tie.away;
  return (
    <article className={cx('rounded-2xl border bg-surface p-3 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]', mine ? 'border-primary ring-2 ring-primary/20' : 'border-line')}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 text-left text-xs text-muted" aria-expanded={open}>
        <span className="truncate">
          {tieTitle(s, tie, t)}
          {tie.court && ` · ${courtName(s, tie.court)}`}
        </span>
        <StatusPill status={tie.status} />
      </button>
      <button type="button" onClick={() => setOpen((o) => !o)} className="mt-2 grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-left">
        <span className={cx('truncate', tie.winner === 'home' ? 'font-bold' : 'font-medium', !tie.home && 'italic text-muted')}>{sideName(s, tie, 'home', t)}</span>
        <span className="text-lg font-bold">{known && tie.status !== 'scheduled' ? tie.score.home : ''}</span>
        <span className={cx('truncate', tie.winner === 'away' ? 'font-bold' : 'font-medium', !tie.away && 'italic text-muted')}>{sideName(s, tie, 'away', t)}</span>
        <span className="text-lg font-bold">{known && tie.status !== 'scheduled' ? tie.score.away : ''}</span>
      </button>
      {open && known && (
        <ul className="tab-in mt-2 divide-y divide-line border-t border-line">
          {tie.matchIds.map((id) => (
            <MatchLine key={id} s={s} m={s.matches[id]} />
          ))}
        </ul>
      )}
    </article>
  );
}

export function StandingsTable({ s, table, highlight }: { s: TournamentState; table: TableView; highlight?: string | null }) {
  const t = useT();
  const [why, setWhy] = useState<string | null>(null);
  const row = why ? table.rows.find((r) => r.team === why) : null;
  const unresolved = table.unresolved.filter((g) => g.length > 1);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        {table.name ? <h3 className="font-semibold">{table.name}</h3> : <span />}
        <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', table.provisional ? 'bg-warn/10 text-warn' : 'bg-ok/10 text-ok')}>
          {table.provisional ? t('table.provisional') : t('table.final')}
        </span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left">{t('table.rank')}</th>
              <th className="px-2 py-2 text-left">{t('table.team')}</th>
              <th className="px-2 py-2 text-center">{t('table.played')}</th>
              <th className="px-2 py-2 text-center">{t('table.won')}</th>
              <th className="px-2 py-2 text-center">{t('table.lost')}</th>
              <th className="px-2 py-2 text-center">{t('table.matches')}</th>
              <th className="px-2 py-2 text-center">{t('table.pointDiff')}</th>
              <th className="px-2 py-2 text-center">{t('table.points')}</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.team} className={cx('border-b border-line last:border-0', highlight === r.team && 'bg-primary/5')}>
                <td className="px-3 py-2 font-bold">{r.rank}</td>
                <td className="px-2 py-2 font-medium">{teamName(s, r.team)}</td>
                <td className="px-2 py-2 text-center">{r.played}</td>
                <td className="px-2 py-2 text-center">{r.won}</td>
                <td className="px-2 py-2 text-center">{r.lost}</td>
                <td className="px-2 py-2 text-center">
                  {r.matchesWon}–{r.matchesLost}
                </td>
                <td className="px-2 py-2 text-center">{signed(r.pointsFor - r.pointsAgainst)}</td>
                <td className="px-2 py-2 text-center font-bold">{r.points}</td>
                <td className="px-2 py-2 text-right">
                  <button type="button" onClick={() => setWhy(r.team)} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-muted hover:bg-surface-2">
                    <HelpCircle size={13} aria-hidden /> {t('table.why')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unresolved.length > 0 && !table.provisional && <p className="mt-2 text-sm text-warn">{t('table.needsDecision')}</p>}
      <Modal open={!!row} onClose={() => setWhy(null)} title={row ? t('table.whyTitle', { team: teamName(s, row.team) ?? '', rank: row.rank }) : ''}>
        {row && <WhyBody s={s} table={table} team={row.team} />}
      </Modal>
    </div>
  );
}

function WhyBody({ s, table, team }: { s: TournamentState; table: TableView; team: string }) {
  const t = useT();
  const steps = stepsFor(team, table.steps);
  if (!steps.length) return <p className="text-sm text-muted">{t('table.whyNone')}</p>;
  return (
    <ol className="space-y-3 text-sm">
      {steps.map((st, i) => (
        <li key={i}>
          <p className="font-medium">{t('table.step', { criterion: t(`crit.${st.criterion}`), teams: st.among.map((x) => teamName(s, x)).join(', ') })}</p>
          <ul className="mt-1 space-y-0.5">
            {[...st.among]
              .sort((a, b) => st.values[b] - st.values[a])
              .map((x) => (
                <li key={x} className={cx('flex justify-between rounded-lg px-2 py-1', x === team ? 'bg-primary/10 font-semibold' : 'bg-surface-2')}>
                  <span>{teamName(s, x)}</span>
                  <span className="">{st.criterion === 'manual' ? `#${-st.values[x] + 1}` : signedIf(st.criterion, st.values[x])}</span>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const signedIf = (c: string, n: number) => (c.endsWith('_diff') ? signed(n) : String(n));

export function Podium({ s, className }: { s: TournamentState; className?: string }) {
  const t = useT();
  if (!s.podium.length) return null;
  return (
    <ol className={cx('grid gap-2', className)}>
      {s.podium.map((p) => (
        <li key={p.place} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
          <Trophy size={18} aria-hidden className={p.place === 1 ? 'text-warn' : 'text-muted'} />
          <span className="text-sm text-muted">{t('bracket.place', { n: p.place })}</span>
          <span className="font-semibold">{teamName(s, p.team)}</span>
        </li>
      ))}
    </ol>
  );
}
