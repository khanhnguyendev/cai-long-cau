'use client';
/**
 * /ref — referee scoring on a phone. Enter the tournament PIN once (12 h cookie), pick the
 * match on your court, then tap the side that won each rally. Taps are queued and sent in
 * order; the score shows them at once. The engine enforces win-by, cap and best-of-N.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, LogOut, Undo2 } from 'lucide-react';
import { Alert, Button, Card, Field, Modal, Spinner, cx, inputCls, useToast } from '@/platform/ui/ui';
import type { MatchView, Side, TourEvent, TournamentState } from '../engine';
import { api, bt } from '../client/api';
import { useTournament } from '../client/useTournament';
import { useErr, useT } from '../client/i18n';
import { courtName, currentGame, players, sideName, teamName, tieTitle } from '../client/format';
import { Header, Offline, StatusPill } from './shared';
import { NotFound } from './Overview';

type Me = { role: 'admin' | 'referee' | null; refereeEnabled: boolean };

export default function Referee({ slug }: { slug: string }) {
  const t = useT();
  const live = useTournament(slug);
  const [me, setMe] = useState<Me | null>(null);
  const [matchId, setMatchId] = useState<string | null>(null);

  const loadMe = useCallback(() => bt<Me>(api.me(slug)).then(setMe, () => setMe({ role: null, refereeEnabled: false })), [slug]);
  useEffect(() => {
    void loadMe();
  }, [loadMe]);
  useEffect(() => {
    const m = new URLSearchParams(location.search).get('m');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep link to a match after hydration
    if (m) setMatchId(m);
  }, []);
  const open = (id: string | null) => {
    setMatchId(id);
    const u = new URL(location.href);
    if (id) u.searchParams.set('m', id);
    else u.searchParams.delete('m');
    history.replaceState(null, '', u);
  };

  if (live.error?.status === 404) return <NotFound />;
  if (!live.state || !me) return <Spinner label={t('common.loading')} />;
  const s = live.state;

  if (!me.role) {
    return (
      <main className="safe-pad mx-auto max-w-md px-4 py-6">
        <Header slug={slug} title={s.config.meta.name} active="referee" />
        <PinForm slug={slug} enabled={me.refereeEnabled} onOk={loadMe} />
      </main>
    );
  }

  const m = matchId ? s.matches[matchId] : null;
  return (
    <>
      {m ? <Pad s={s} m={m} send={live.send} onBack={() => open(null)} onOpen={open} /> : <Picker slug={slug} s={s} onOpen={open} role={me.role} onSignOut={loadMe} />}
      <Offline show={live.stale} />
    </>
  );
}

function PinForm({ slug, enabled, onOk }: { slug: string; enabled: boolean; onOk: () => void }) {
  const t = useT();
  const err = useErr();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!enabled) return <Alert kind="info">{t('ref.noPin')}</Alert>;
  const submit = async () => {
    setError(null);
    try {
      await bt(api.referee(slug), { method: 'POST', body: { pin } });
      onOk();
      return true;
    } catch (e) {
      setError(err(e));
      return false;
    }
  };
  return (
    <Card title={t('ref.pin')}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field id="bt-pin" label={t('ref.pin')} hint={t('ref.pinHint')}>
          <input id="bt-pin" className={cx(inputCls, 'text-center text-2xl tracking-[0.4em]')} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" disabled={pin.length < 4}>
          {t('ref.enter')}
        </Button>
      </form>
    </Card>
  );
}

function Picker({ slug, s, onOpen, role, onSignOut }: { slug: string; s: TournamentState; onOpen: (id: string) => void; role: 'admin' | 'referee'; onSignOut: () => void }) {
  const t = useT();
  const playable = s.order.flatMap((id) => s.ties[id].matchIds).map((id) => s.matches[id]).filter((m) => m.home && m.away && (m.status === 'live' || m.status === 'scheduled'));
  const signOut = async () => {
    await bt(api.referee(slug), { method: 'DELETE' }).catch(() => {});
    onSignOut();
  };
  return (
    <main className="safe-pad mx-auto max-w-md px-4 py-6">
      <Header slug={slug} title={s.config.meta.name} active="referee" />
      <h2 className="mb-3 text-lg font-bold">{t('ref.pick')}</h2>
      <div className="space-y-3">
        {s.courts.map((c) => {
          const ids = [...c.live, ...(c.next ? [c.next] : [])];
          return (
            <section key={c.id} className="rounded-2xl border border-line bg-surface p-3">
              <p className="mb-2 font-semibold">{c.name}</p>
              {ids.length === 0 ? (
                <p className="text-sm text-muted">{t('screen.courtFree')}</p>
              ) : (
                <div className="space-y-2">
                  {ids.map((id) => (
                    <MatchButton key={id} s={s} m={s.matches[id]} onOpen={onOpen} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <details className="mt-6">
        <summary className="cursor-pointer text-sm text-muted">
          {t('hub.schedule')} ({playable.length})
        </summary>
        <div className="mt-2 space-y-2">
          {playable.map((m) => (
            <MatchButton key={m.id} s={s} m={m} onOpen={onOpen} />
          ))}
        </div>
      </details>
      {role === 'referee' && (
        <button type="button" onClick={signOut} className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <LogOut size={14} aria-hidden /> {t('ref.signOut')}
        </button>
      )}
    </main>
  );
}

function MatchButton({ s, m, onOpen }: { s: TournamentState; m: MatchView; onOpen: (id: string) => void }) {
  const t = useT();
  const tie = s.ties[m.tieId];
  const g = currentGame(m);
  return (
    <button type="button" data-match={m.id} onClick={() => onOpen(m.id)} className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-left hover:bg-surface-2">
      <span className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">
          {tieTitle(s, tie, t)} · {courtName(s, m.court)} · <b className="text-fg">{m.code}</b>
        </span>
        <StatusPill status={m.status} />
      </span>
      <span className="mt-1 grid grid-cols-[1fr_auto] gap-x-2 text-sm">
        <span className="truncate">
          <b>{teamName(s, tie.home)}</b> · {players(m, 'home')}
        </span>
        <span className="font-bold">{m.status === 'live' ? g.home : ''}</span>
        <span className="truncate">
          <b>{teamName(s, tie.away)}</b> · {players(m, 'away')}
        </span>
        <span className="font-bold">{m.status === 'live' ? g.away : ''}</span>
      </span>
    </button>
  );
}

function Pad({ s, m, send, onBack, onOpen }: { s: TournamentState; m: MatchView; send: (e: TourEvent) => Promise<{ ok: boolean; error?: string }>; onBack: () => void; onOpen: (id: string) => void }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const tie = s.ties[m.tieId];
  const [queue, setQueue] = useState<Side[]>([]);
  const busy = useRef(false);
  const [confirm, setConfirm] = useState<{ kind: 'walkover' | 'retire'; side: Side } | null>(null);
  const [first, setFirst] = useState<Side>('home');

  // Send queued rallies one by one, in order.
  useEffect(() => {
    if (busy.current || !queue.length) return;
    busy.current = true;
    const side = queue[0];
    void send({ type: 'point', matchId: m.id, side }).then((r) => {
      busy.current = false;
      if (!r.ok) {
        toast(err(r.error), 'error');
        setQueue([]);
      } else setQueue((q) => q.slice(1));
    });
  }, [queue, send, m.id, toast, err]);

  const act = async (e: TourEvent) => {
    const r = await send(e);
    if (!r.ok) toast(err(r.error), 'error');
    return r.ok;
  };

  const g = currentGame(m);
  const shown = { home: g.home + queue.filter((x) => x === 'home').length, away: g.away + queue.filter((x) => x === 'away').length };
  const done = m.status === 'done';
  const nextOnCourt = done ? s.courts.find((c) => c.id === m.court)?.next : null;

  const half = (x: Side) => (
    <button
      type="button"
      data-side={x}
      disabled={done || m.status === 'skipped' || m.status === 'scheduled'}
      onClick={() => setQueue((q) => [...q, x])}
      className={cx(
        'relative flex flex-1 flex-col items-center justify-center gap-1 rounded-3xl p-4 text-center transition-transform active:scale-[0.98] disabled:opacity-60',
        x === 'home' ? 'bg-[var(--bp)] text-white' : 'bg-[var(--ba)] text-[#0b1f3f]',
        m.winner === x && 'ring-4 ring-ok',
      )}
    >
      <span className="text-sm font-bold uppercase tracking-wide opacity-80">{teamName(s, tie[x])}</span>
      <span className="text-base font-semibold">{players(m, x)}</span>
      <span key={shown[x]} className="tv-pop text-[min(28vw,9rem)] font-black leading-none">
        {shown[x]}
      </span>
      {m.server === x && !done && <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-[#0b1f3f]">{t('match.serving')}</span>}
      {m.gamePoint[x] && <span className="pulse-warn absolute left-3 top-3 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-danger-fg">{t('match.gamePoint')}</span>}
    </button>
  );

  return (
    <main
      className="safe-pad mx-auto flex h-dvh max-w-xl flex-col gap-3 px-3 py-3"
      style={{ '--bp': s.config.meta.branding.primary, '--ba': s.config.meta.branding.accent } as React.CSSProperties}
    >
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} aria-label={t('ref.back')} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {courtName(s, m.court)} · {tieTitle(s, tie, t)} · {m.code} · {sideName(s, tie, 'home', t)} {tie.score.home}–{tie.score.away} {sideName(s, tie, 'away', t)}
        </span>
      </div>
      {m.games.length > 1 && (
        <p className="text-center text-sm text-muted">{m.games.slice(0, -1).map((x) => `${x.home}–${x.away}`).join(' · ')}</p>
      )}
      {m.changeEnds && <Alert kind="warn">{t('match.changeEnds')}</Alert>}

      {m.status === 'scheduled' ? (
        <Card title={t('ref.start')}>
          <p className="mb-2 text-sm text-muted">{t('ref.firstServer')}</p>
          <div className="mb-4 grid grid-cols-2 gap-2">
            {(['home', 'away'] as const).map((x) => (
              <button key={x} type="button" onClick={() => setFirst(x)} className={cx('rounded-xl border px-3 py-3 text-sm font-semibold', first === x ? 'border-primary bg-primary text-on-primary' : 'border-line-strong')}>
                {teamName(s, tie[x])}
                <span className="block text-xs font-normal opacity-80">{players(m, x)}</span>
              </button>
            ))}
          </div>
          <Button size="xl" className="w-full" onClick={() => act({ type: 'match_started', matchId: m.id, firstServer: first })}>
            {t('ref.start')}
          </Button>
        </Card>
      ) : (
        <>
          <p className="text-center text-xs text-muted">{done ? t('ref.done') : t('ref.tapToScore')}</p>
          <div className="flex min-h-0 flex-1 flex-col gap-3 landscape:flex-row">
            {half('home')}
            {half('away')}
          </div>
        </>
      )}

      <div className="grid grid-cols-3 gap-2 [&_button]:whitespace-nowrap">
        <Button variant="secondary" icon={<Undo2 size={18} />} disabled={!m.canUndo || queue.length > 0} onClick={() => act({ type: 'undo', matchId: m.id })}>
          {t('ref.undo')}
        </Button>
        <Button variant="secondary" disabled={done} onClick={() => setConfirm({ kind: 'walkover', side: 'home' })}>
          {t('ref.walkover')}
        </Button>
        <Button variant="secondary" disabled={done || m.status === 'scheduled'} onClick={() => setConfirm({ kind: 'retire', side: 'home' })}>
          {t('ref.retire')}
        </Button>
      </div>
      {done && nextOnCourt && (
        <Button size="lg" onClick={() => onOpen(nextOnCourt)}>
          {t('ref.nextMatch')}: {s.matches[nextOnCourt].code}
        </Button>
      )}

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.kind === 'walkover' ? t('ref.walkover') : t('ref.retire')}>
        {confirm && (
          <div className="grid gap-2">
            {(['home', 'away'] as const).map((x) => (
              <Button
                key={x}
                variant={confirm.kind === 'retire' ? 'danger' : 'primary'}
                onClick={async () => {
                  const ok = await act(confirm.kind === 'walkover' ? { type: 'walkover', matchId: m.id, winner: x } : { type: 'retire', matchId: m.id, side: x });
                  if (ok) setConfirm(null);
                  return ok;
                }}
              >
                {t(confirm.kind === 'walkover' ? 'ref.walkoverWho' : 'ref.retireWho', { team: teamName(s, tie[x]) ?? '' })}
              </Button>
            ))}
          </div>
        )}
      </Modal>
    </main>
  );
}
