'use client';
import Link from 'next/link';
import { CalendarDays, MapPin, MonitorPlay, Network } from 'lucide-react';
import { Alert, Spinner } from '@/platform/ui/ui';
import { useTournament } from '../client/useTournament';
import { useT } from '../client/i18n';
import { Header, Offline, Podium, StandingsTable, TieCard } from './shared';

export default function Overview({ slug }: { slug: string }) {
  const t = useT();
  const { state, error, stale } = useTournament(slug);
  if (error?.status === 404) return <NotFound />;
  if (!state) return <Spinner inline label={t('common.loading')} />;
  const m = state.config.meta;
  return (
    <main className="safe-pad mx-auto max-w-3xl px-4 py-6">
      <Header slug={slug} title={m.name} active="overview" />
      <div className="tab-in">
        <p className="-mt-2 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {m.tagline && <span className="italic">{m.tagline}</span>}
          <span className="inline-flex items-center gap-1">
            <CalendarDays size={14} aria-hidden /> {new Date(m.date + 'T00:00:00').toLocaleDateString('vi-VN')}
          </span>
          {m.venue && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} aria-hidden /> {m.venue}
            </span>
          )}
          <span>{t(`status.${state.status}`)}</span>
        </p>

        <div className="mb-6 grid grid-cols-2 gap-2">
          <Link href={`/badminton-tour/t/${slug}/screen`} className="lift space space-badminton flex items-center gap-2 p-4 font-semibold">
            <MonitorPlay size={20} aria-hidden /> {t('nav.screen')}
            {state.live.length > 0 && <span className="ml-auto rounded-full bg-danger px-2 text-xs text-white">{state.live.length}</span>}
          </Link>
          <Link href={`/badminton-tour/t/${slug}/bracket`} className="lift space space-badminton flex items-center gap-2 p-4 font-semibold">
            <Network size={20} aria-hidden /> {t('nav.bracket')}
          </Link>
        </div>
        <p className="mb-6 text-sm text-muted">{t('hub.share')}</p>

        {state.podium.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-2 text-lg font-bold">{t('bracket.podium')}</h2>
            <Podium s={state} className="settle" />
          </section>
        )}

        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">{t('hub.schedule')}</h2>
          <div className="space-y-6">
            {state.stages.map((st) => (
              <div key={st.id}>
                <h3 className="mb-2 font-semibold">{st.name}</h3>
                <div className="space-y-4">
                  {st.rounds.map((r) => (
                    <div key={`${r.groupId}-${r.round}`} className="settle grid gap-2 sm:grid-cols-2">
                      {r.tieIds.map((id) => (
                        <TieCard key={id} s={state} tie={state.ties[id]} defaultOpen={state.ties[id].status === 'live'} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {state.stages.some((s) => s.tables.length) && (
          <section className="mb-8">
            <h2 className="mb-3 text-lg font-bold">{t('hub.standings')}</h2>
            <div className="space-y-6">
              {state.stages.flatMap((st) => st.tables.map((tb) => <StandingsTable key={`${st.id}-${tb.groupId}`} s={state} table={tb} />))}
            </div>
          </section>
        )}
      </div>
      <Offline show={stale} />
    </main>
  );
}

export function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Alert kind="error">Không tìm thấy giải. · Tournament not found.</Alert>
      <Link href="/badminton-tour" className="mt-4 inline-block text-sm underline">
        /badminton-tour
      </Link>
    </main>
  );
}
