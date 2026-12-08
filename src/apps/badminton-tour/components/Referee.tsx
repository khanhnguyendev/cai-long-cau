'use client';
/**
 * /ref — referee scoring on a phone. Each match has exactly one referee, given by an admin:
 * either a Google account (assigned by email) or whoever scans the match's single-use QR first
 * (`?m=<match>&k=<token>`, then types a name). A newer assignment revokes the older one.
 * Pick one of your matches, then tap the side that won each rally ("−" takes a point back).
 * Taps are queued and sent in order; the score shows them at once. The engine enforces the rules.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, LogIn, LogOut, Minus, Plus, QrCode, Undo2 } from 'lucide-react';
import { Alert, Button, Card, Field, Modal, Spinner, cx, inputCls, usePress, useToast } from '@/platform/ui/ui';
import { signInWithGoogle } from '@/platform/client/googleAuth';
import type { MatchView, Side, TourEvent, TournamentState } from '../engine';
import { api, bt } from '../client/api';
import { useTournament } from '../client/useTournament';
import { useErr, useT } from '../client/i18n';
import { courtName, currentGame, players, sideName, teamName, tieTitle } from '../client/format';
import { Header, Offline, StatusPill } from './shared';
import { NotFound } from './Overview';

type Me = { role: 'admin' | 'referee' | null; matches: string[]; email: string | null };
const NAME_KEY = 'bt-ref-name';

export default function Referee({ slug }: { slug: string }) {
  const t = useT();
  const live = useTournament(slug);
  const [me, setMe] = useState<Me | null>(null);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [claim, setClaim] = useState<{ matchId: string; token: string } | null>(null);

  const loadMe = useCallback(() => bt<Me>(api.me(slug)).then(setMe, () => setMe({ role: null, matches: [], email: null })), [slug]);
  useEffect(() => {
    void loadMe();
  }, [loadMe]);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const m = q.get('m');
    const k = q.get('k');
    /* eslint-disable react-hooks/set-state-in-effect -- deep link (match, QR token) read after hydration */
    if (m && k) setClaim({ matchId: m, token: k });
    else if (m) setMatchId(m);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const open = (id: string | null) => {
    setMatchId(id);
    const u = new URL(location.href);
    u.searchParams.delete('k');
    if (id) u.searchParams.set('m', id);
    else u.searchParams.delete('m');
    history.replaceState(null, '', u);
  };
  // A refused event means an admin gave the match to someone else: re-read what we may do.
  const { send: rawSend } = live;
  const send = useCallback(
    async (e: TourEvent) => {
      const r = await rawSend(e);
      if (!r.ok && r.error === 'not_referee') void loadMe();
      return r;
    },
    [rawSend, loadMe],
  );

  if (live.error?.status === 404) return <NotFound />;
  if (!live.state || !me) return <Spinner label={t('common.loading')} />;
  const s = live.state;

  if (claim) {
    return (
      <main className="safe-pad mx-auto max-w-md px-4 py-6">
        <Header slug={slug} title={s.config.meta.name} active="referee" />
        <Claim
          slug={slug}
          s={s}
          {...claim}
          onDone={async () => {
            setClaim(null);
            await loadMe();
            open(claim.matchId);
          }}
          onSkip={() => {
            setClaim(null);
            open(null);
          }}
        />
      </main>
    );
  }

  const mine = (id: string) => me.role === 'admin' || me.matches.includes(id);
  const m = matchId ? s.matches[matchId] : null;
  if (!me.role || (m && !mine(m.id))) {
    return (
      <main className="safe-pad mx-auto max-w-md px-4 py-6">
        <Header slug={slug} title={s.config.meta.name} active="referee" />
        <NoAccess email={me.email} other={!!me.role} onBack={me.role ? () => open(null) : null} />
      </main>
    );
  }
  return (
    <>
      {m ? <Pad key={m.id} s={s} m={m} send={send} onBack={() => open(null)} onOpen={(id) => open(mine(id) ? id : null)} /> : <Picker slug={slug} s={s} onOpen={open} me={me} onSignOut={loadMe} />}
      <Offline show={live.stale} />
    </>
  );
}

/** First scan of a match's QR: show the match, ask for a name, take the match. */
function Claim({ slug, s, matchId, token, onDone, onSkip }: { slug: string; s: TournamentState; matchId: string; token: string; onDone: () => Promise<void>; onSkip: () => void }) {
  const t = useT();
  const err = useErr();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the name typed last time, from this device
    setName(localStorage.getItem(NAME_KEY) ?? '');
  }, []);
  const m = s.matches[matchId];
  if (!m) return <Alert kind="error">{t('err.unknown_match')}</Alert>;
  const tie = s.ties[m.tieId];
  const submit = async () => {
    setError(null);
    try {
      await bt(api.referee(slug), { method: 'POST', body: { matchId, token, name } });
      localStorage.setItem(NAME_KEY, name.trim());
      await onDone();
      return true;
    } catch (e) {
      setError(err(e));
      return false;
    }
  };
  return (
    <div className="tab-in space-y-4">
      <Card title={t('ref.claimTitle')}>
        <div className="mb-4 rounded-xl bg-surface-2 p-3">
          <p className="text-xs text-muted">
            {courtName(s, m.court)} · {tieTitle(s, tie, t)} · <b className="text-fg">{m.code}</b>
          </p>
          <p className="mt-1 text-sm">
            <b>{sideName(s, tie, 'home', t)}</b> · {players(m, 'home')}
          </p>
          <p className="text-sm">
            <b>{sideName(s, tie, 'away', t)}</b> · {players(m, 'away')}
          </p>
        </div>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id="bt-ref-name" label={t('ref.name')} hint={t('ref.nameHint')}>
            <input id="bt-ref-name" className={inputCls} autoComplete="name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" disabled={!name.trim()}>
            {t('ref.claim')}
          </Button>
        </form>
      </Card>
      <button type="button" onClick={onSkip} className="text-sm text-muted underline">
        {t('ref.claimSkip')}
      </button>
    </div>
  );
}

/** Not this device's match (or none at all): say how referees get one. */
function NoAccess({ email, other, onBack }: { email: string | null; other: boolean; onBack: (() => void) | null }) {
  const t = useT();
  return (
    <Card title={other ? t('ref.notYours') : t('ref.noMatch')}>
      <div className="space-y-4 text-sm">
        <p className="flex gap-2">
          <QrCode size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          {t('ref.howQr')}
        </p>
        <p className="flex gap-2">
          <LogIn size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          {t('ref.howEmail')}
        </p>
        {email ? (
          <Alert kind="info">{t(other ? 'ref.signedIn' : 'ref.signedInNone', { email })}</Alert>
        ) : (
          <Button variant="secondary" className="w-full" icon={<LogIn size={18} />} onClick={() => signInWithGoogle(location.pathname + location.search)}>
            {t('ref.signIn')}
          </Button>
        )}
        {onBack && (
          <Button variant="secondary" className="w-full" onClick={onBack}>
            {t('ref.myMatches')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function Picker({ slug, s, onOpen, me, onSignOut }: { slug: string; s: TournamentState; onOpen: (id: string) => void; me: Me; onSignOut: () => void }) {
  const t = useT();
  const toast = useToast();
  const signOut = async () => {
    await bt(api.referee(slug), { method: 'DELETE' }).catch(() => {});
    toast(t('ref.signedOut'), 'ok');
    onSignOut();
  };
  if (me.role === 'referee') {
    // Your matches in playing order; finished ones last.
    const order = s.order.flatMap((id) => s.ties[id].matchIds);
    const mine = order.filter((id) => me.matches.includes(id)).map((id) => s.matches[id]);
    const open = mine.filter((m) => m.status !== 'done' && m.status !== 'skipped');
    const done = mine.filter((m) => m.status === 'done' || m.status === 'skipped');
    return (
      <main className="safe-pad mx-auto max-w-md px-4 py-6">
        <Header slug={slug} title={s.config.meta.name} active="referee" />
        <div className="tab-in">
          <h2 className="mb-3 text-lg font-bold">{t('ref.myMatches')}</h2>
          <div className="settle space-y-2">
            {open.length === 0 && <p className="text-sm text-muted">{t('ref.allDone')}</p>}
            {open.map((m) => (
              <MatchButton key={m.id} s={s} m={m} onOpen={onOpen} />
            ))}
          </div>
          {done.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer text-sm text-muted">
                {t('ref.finished')} ({done.length})
              </summary>
              <div className="mt-2 space-y-2">
                {done.map((m) => (
                  <MatchButton key={m.id} s={s} m={m} onOpen={onOpen} />
                ))}
              </div>
            </details>
          )}
          {me.email && <p className="mt-6 text-sm text-muted">{t('ref.signedIn', { email: me.email })}</p>}
          <button type="button" onClick={signOut} className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
            <LogOut size={14} aria-hidden /> {t('ref.signOut')}
          </button>
        </div>
      </main>
    );
  }
  const playable = s.order.flatMap((id) => s.ties[id].matchIds).map((id) => s.matches[id]).filter((m) => m.home && m.away && (m.status === 'live' || m.status === 'scheduled'));
  return (
    <main className="safe-pad mx-auto max-w-md px-4 py-6">
      <Header slug={slug} title={s.config.meta.name} active="referee" />
      <div className="tab-in">
        <h2 className="mb-3 text-lg font-bold">{t('ref.pick')}</h2>
        <div className="settle space-y-3">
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
      </div>
    </main>
  );
}

function MatchButton({ s, m, onOpen }: { s: TournamentState; m: MatchView; onOpen: (id: string) => void }) {
  const t = useT();
  const tie = s.ties[m.tieId];
  const g = currentGame(m);
  return (
    <button type="button" data-match={m.id} onClick={() => onOpen(m.id)} className="w-full cursor-pointer rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-left transition-[background-color,border-color,transform] duration-150 hover:bg-surface-2 active:scale-[0.97]">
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
  // Taps not yet confirmed by the server: +1 / −1 for a side, sent one by one in order.
  const [queue, setQueue] = useState<{ side: Side; d: 1 | -1 }[]>([]);
  const busy = useRef(false);
  const [confirm, setConfirm] = useState<{ kind: 'walkover' | 'retire'; side: Side } | null>(null);
  const [first, setFirst] = useState<Side>('home');

  useEffect(() => {
    if (busy.current || !queue.length) return;
    busy.current = true;
    const { side, d } = queue[0];
    void send({ type: d > 0 ? 'point' : 'point_removed', matchId: m.id, side }).then((r) => {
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
  const pending = (x: Side) => queue.reduce((n, q) => (q.side === x ? n + q.d : n), 0);
  const shown = { home: g.home + pending('home'), away: g.away + pending('away') };
  const done = m.status === 'done';
  const nextOnCourt = done ? s.courts.find((c) => c.id === m.court)?.next : null;

  const locked = m.status === 'skipped' || m.status === 'scheduled' || m.endedBy === 'retired';
  const half = (x: Side) => (
    <ScoreTile
      side={x}
      disabled={done || locked}
      // "−" also reopens the game (or match) its last point ended; the server checks the rest.
      canMinus={!locked && (queue.length ? shown[x] > 0 : m.canRemove[x])}
      onScore={() => setQueue((q) => [...q, { side: x, d: 1 }])}
      onMinus={() => setQueue((q) => [...q, { side: x, d: -1 }])}
      labels={{ plus: t('ref.plus', { team: teamName(s, tie[x]) ?? '' }), minus: t('ref.minus', { team: teamName(s, tie[x]) ?? '' }) }}
      won={m.winner === x}
      team={teamName(s, tie[x]) ?? ''}
      who={players(m, x)}
      score={shown[x]}
      serving={m.server === x && !done ? t('match.serving') : null}
      gamePoint={m.gamePoint[x] ? t('match.gamePoint') : null}
    />
  );

  return (
    <main
      className="tab-in safe-pad mx-auto flex h-dvh max-w-xl flex-col gap-3 px-3 py-3"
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
              <button key={x} type="button" onClick={() => setFirst(x)} className={cx('cursor-pointer rounded-xl border px-3 py-3 text-sm font-semibold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.97]', first === x ? 'border-primary bg-primary text-on-primary' : 'border-line-strong')}>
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
          <p className="text-center text-xs text-muted landscape:max-lg:hidden">{done ? t('ref.done') : t('ref.tapToScore')}</p>
          <div className="flex min-h-0 flex-1 flex-col gap-3 landscape:flex-row">
            {half('home')}
            {half('away')}
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-2 [&_button]:whitespace-nowrap">
        <Button variant="secondary" disabled={done} onClick={() => setConfirm({ kind: 'walkover', side: 'home' })}>
          {t('ref.walkover')}
        </Button>
        {m.endedBy === 'retired' ? (
          <Button variant="secondary" icon={<Undo2 size={18} />} onClick={() => act({ type: 'undo', matchId: m.id })}>
            {t('ref.unretire')}
          </Button>
        ) : (
          <Button variant="secondary" disabled={done || m.status === 'scheduled'} onClick={() => setConfirm({ kind: 'retire', side: 'home' })}>
            {t('ref.retire')}
          </Button>
        )}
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

/**
 * One half of the scoring pad: tap anywhere on the score (or "+") to add the rally, "−" to take one
 * back. Both answer a tap like every CLC button (sink + ripple); the score lands with the Ma Sói pop.
 */
function ScoreTile(p: {
  side: Side;
  disabled: boolean;
  canMinus: boolean;
  onScore: () => void;
  onMinus: () => void;
  labels: { plus: string; minus: string };
  won: boolean;
  team: string;
  who: string;
  score: number;
  serving: string | null;
  gamePoint: string | null;
}) {
  const tap = usePress(p.onScore);
  const plus = usePress(p.onScore);
  const minus = usePress(p.onMinus);
  const step = 'btn relative isolate flex h-14 cursor-pointer select-none items-center justify-center rounded-2xl bg-black/15 landscape:max-lg:h-11 transition-[transform,opacity] duration-150 disabled:cursor-default disabled:opacity-35';
  return (
    <div
      className={cx(
        'relative flex min-h-0 flex-1 flex-col gap-2 rounded-3xl p-2 transition-[box-shadow,opacity] duration-150',
        p.side === 'home' ? 'bg-[var(--bp)] text-white' : 'bg-[var(--ba)] text-[#0b1f3f]',
        p.disabled && !p.canMinus && 'opacity-60',
        p.won && 'ring-4 ring-ok',
      )}
    >
      <button
        type="button"
        data-side={p.side}
        disabled={p.disabled}
        onClick={tap.handle}
        aria-label={p.labels.plus}
        className="btn relative isolate flex min-h-0 flex-1 cursor-pointer select-none flex-col items-center justify-center gap-1 overflow-hidden rounded-[20px] px-3 pt-9 text-center transition-transform duration-150 disabled:cursor-default"
      >
        {tap.layer}
        <span className="text-sm font-bold uppercase tracking-wide opacity-80">{p.team}</span>
        <span className="text-base font-semibold">{p.who}</span>
        <span key={p.score} className="tv-pop text-[min(24vw,8rem,22dvh)] font-black leading-none tabular-nums">
          {p.score}
        </span>
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!p.canMinus} onClick={minus.handle} data-step="minus" aria-label={p.labels.minus} className={step}>
          {minus.layer}
          <Minus size={26} strokeWidth={3} aria-hidden />
        </button>
        <button type="button" disabled={p.disabled} onClick={plus.handle} data-step="plus" aria-label={p.labels.plus} className={step}>
          {plus.layer}
          <Plus size={26} strokeWidth={3} aria-hidden />
        </button>
      </div>
      {p.serving && <span className="tab-in pointer-events-none absolute right-4 top-4 rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-[#0b1f3f]">{p.serving}</span>}
      {p.gamePoint && <span className="pulse-warn pointer-events-none absolute left-4 top-4 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-danger-fg">{p.gamePoint}</span>}
    </div>
  );
}
