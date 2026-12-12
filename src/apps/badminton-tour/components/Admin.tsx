'use client';
/**
 * /admin — tournament admin (CLC admins, Google sign-in). Every change is an event: results,
 * corrections (with a reason), config edits (a regenerate once play started), manual tiebreaks.
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Mail, QrCode, X } from 'lucide-react';
import { Alert, Button, Card, Field, Modal, Segmented, Spinner, cx, inputCls, useToast } from '@/platform/ui/ui';
import { qrDataUrl } from '@/platform/client/qr';
import { parseConfig, type MatchView, type TableView, type TourEvent, type TournamentConfig, type TournamentState } from '../engine';
import { api, bt, BtError } from '../client/api';
import { useTournament } from '../client/useTournament';
import { useErr, useT } from '../client/i18n';
import { courtName, gamesText, players, sideName, teamName, tieTitle } from '../client/format';
import { AdminSignIn } from './AdminSignIn';
import { DrawTeams } from './DrawTeams';
import { Header, Offline, StatusPill } from './shared';
import { NotFound } from './Overview';

type Tab = 'results' | 'teams' | 'config' | 'access' | 'event' | 'log';
type Send = (e: TourEvent) => Promise<{ ok: boolean; error?: string }>;

interface RefereeInfo {
  matchId: string;
  email: string | null;
  name: string | null;
  /** Unscanned QR token (admins only). */
  token: string | null;
  claimed: boolean;
}

interface AdminData {
  referees: RefereeInfo[];
  link: { id: string; title: string; eventTitle: string; eventSlug: string } | null;
  linkable: { id: string; title: string; eventTitle: string; startsAt: string; linked: boolean; taken: boolean }[];
  log: { seq: number; type: string; actor: string; at: string; event: Record<string, unknown> }[];
  eventCount: number;
}

export default function Admin({ slug }: { slug: string }) {
  const t = useT();
  const live = useTournament(slug);
  const [data, setData] = useState<AdminData | null>(null);
  // denied: who is signed in (null = nobody), so the page can offer sign-in or a switch
  const [denied, setDenied] = useState<{ email: string | null } | null>(null);
  const [tab, setTab] = useState<Tab>('results');

  const reload = useCallback(
    () =>
      bt<AdminData>(api.admin(slug)).then(setData, (e: BtError) => {
        if (e.status === 401 || e.status === 403)
          bt<{ email: string | null }>(api.me(slug)).then(
            (m) => setDenied({ email: m.email }),
            () => setDenied({ email: null }),
          );
      }),
    [slug],
  );
  // once denied, stop asking on every live update: signing in comes back with a fresh page load
  const isDenied = denied !== null;
  useEffect(() => {
    if (!isDenied) void reload();
  }, [reload, live.view?.v, isDenied]);

  if (live.error?.status === 404) return <NotFound />;
  if (denied)
    return (
      <main className="safe-pad mx-auto max-w-md px-4 py-6">
        <Header slug={slug} active="admin" />
        <AdminSignIn why={t('admin.needLogin')} email={denied.email} onSignedOut={() => setDenied({ email: null })} />
      </main>
    );
  if (!live.state || !data) return <Spinner label={t('common.loading')} />;
  const s = live.state;

  return (
    <main className="safe-pad mx-auto max-w-3xl px-4 py-6">
      <Header slug={slug} title={s.config.meta.name} active="admin" />
      <div className="mb-4 overflow-x-auto">
        <Segmented
          label={t('admin.title')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'results', label: t('admin.tab.results') },
            { value: 'teams', label: t('admin.tab.teams') },
            { value: 'config', label: t('admin.tab.config') },
            { value: 'access', label: t('admin.tab.access') },
            { value: 'event', label: t('admin.tab.event') },
            { value: 'log', label: t('admin.tab.log') },
          ]}
        />
      </div>
      {s.orphans.length > 0 && (
        <div className="mb-4">
          <Alert kind="warn">{t('admin.orphans', { n: s.orphans.length, ids: s.orphans.join(', ') })}</Alert>
        </div>
      )}
      {/* Tab content rises in, as in the Ma Sói GM and player apps. */}
      <div key={tab} className="tab-in">
        {tab === 'results' && <Results s={s} send={live.send} />}
        {tab === 'teams' && <Teams s={s} send={live.send} />}
        {tab === 'config' && <ConfigEditor s={s} send={live.send} />}
        {tab === 'access' && <Access slug={slug} s={s} data={data} reload={reload} />}
        {tab === 'event' && <EventTab slug={slug} s={s} data={data} reload={reload} send={live.send} />}
        {tab === 'log' && <Log data={data} />}
      </div>
      <Offline show={live.stale} />
    </main>
  );
}

// ---------------------------------------------------------------- results
function Results({ s, send }: { s: TournamentState; send: Send }) {
  const t = useT();
  const [edit, setEdit] = useState<string | null>(null);
  const decisions = s.stages.flatMap((st) => st.tables.filter((tb) => !tb.provisional && tb.unresolved.some((g) => g.length > 1)).map((tb) => ({ st, tb })));
  return (
    <div className="space-y-6">
      {decisions.map(({ st, tb }) => (
        <Decide key={`${st.id}-${tb.groupId}`} s={s} stageId={st.id} table={tb} send={send} />
      ))}
      {s.stages.map((st) => (
        <section key={st.id}>
          <h2 className="mb-2 font-bold">{st.name}</h2>
          <div className="space-y-3">
            {st.rounds.flatMap((r) =>
              r.tieIds.map((id) => {
                const tie = s.ties[id];
                return (
                  <div key={id} className="rounded-2xl border border-line bg-surface p-3">
                    <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">
                        {tieTitle(s, tie, t)} · {sideName(s, tie, 'home', t)} {t('common.vs')} {sideName(s, tie, 'away', t)}
                      </span>
                      <span className="flex items-center gap-2">
                        {tie.home && tie.away && tie.status !== 'scheduled' && (
                          <b className="">
                            {tie.score.home}–{tie.score.away}
                          </b>
                        )}
                        <StatusPill status={tie.status} />
                      </span>
                    </div>
                    {tie.home && tie.away && (
                      <ul className="divide-y divide-line">
                        {tie.matchIds.map((mid) => {
                          const m = s.matches[mid];
                          return (
                            <li key={mid} className="flex items-center gap-2 py-1.5 text-sm">
                              <span className="w-10 rounded-md bg-surface-2 text-center text-xs font-bold">{m.code}</span>
                              <span className="min-w-0 flex-1 truncate text-muted">
                                {players(m, 'home')} · {players(m, 'away')}
                              </span>
                              <span className="font-semibold">{m.status === 'done' || m.status === 'live' ? gamesText(m) : ''}</span>
                              <Button size="sm" variant="secondary" disabled={m.status === 'skipped' || s.status === 'finished'} onClick={() => setEdit(mid)}>
                                {t('admin.quick')}
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </section>
      ))}
      {edit && <QuickEntry s={s} m={s.matches[edit]} send={send} onClose={() => setEdit(null)} />}
    </div>
  );
}

function QuickEntry({ s, m, send, onClose }: { s: TournamentState; m: MatchView; send: Send; onClose: () => void }) {
  const t = useT();
  const err = useErr();
  const tie = s.ties[m.tieId];
  const n = m.rule.bestOf;
  const [games, setGames] = useState<string[][]>(() => Array.from({ length: n }, (_, i) => [String(m.games[i]?.home ?? ''), String(m.games[i]?.away ?? '')]));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const had = m.status !== 'scheduled';
  const run = async (e: TourEvent) => {
    setError(null);
    const r = await send(e);
    if (r.ok) onClose();
    else setError(err(r.error));
    return r.ok;
  };
  const filled = games.filter((g) => g[0] !== '' && g[1] !== '').map(([h, a]) => ({ home: Number(h), away: Number(a) }));
  return (
    <Modal open onClose={onClose} title={`${tieTitle(s, tie, t)} · ${m.code} · ${courtName(s, m.court)}`}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{t('admin.quickHint')}</p>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-semibold">
          <span className="truncate">{teamName(s, tie.home)}</span>
          <span />
          <span className="truncate text-right">{teamName(s, tie.away)}</span>
          {games.map((g, i) => (
            <div key={i} className="contents">
              {[0, 1].map((k) => (
                <input
                  key={k}
                  aria-label={`${i + 1}-${k}`}
                  inputMode="numeric"
                  className={cx(inputCls, 'text-center text-xl', k === 1 && 'col-start-3')}
                  value={g[k]}
                  onChange={(e) => setGames((gs) => gs.map((x, j) => (j === i ? (k === 0 ? [e.target.value.replace(/\D/g, ''), x[1]] : [x[0], e.target.value.replace(/\D/g, '')]) : x)))}
                />
              ))}
            </div>
          ))}
        </div>
        {had && (
          <Field id="bt-reason" label={t('admin.reason')}>
            <input id="bt-reason" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && <Alert kind="error">{error}</Alert>}
        <Button className="w-full" disabled={!filled.length} onClick={() => run({ type: 'match_result_set', matchId: m.id, games: filled, reason: reason || undefined })}>
          {t('common.save')}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          {(['home', 'away'] as const).map((x) => (
            <Button key={x} variant="secondary" size="sm" onClick={() => run({ type: 'walkover', matchId: m.id, winner: x, reason: reason || undefined })}>
              W.O. → {teamName(s, tie[x])}
            </Button>
          ))}
        </div>
        {had && (
          <Button variant="danger" size="sm" disabled={!reason} onClick={() => run({ type: 'match_reset', matchId: m.id, reason })}>
            {t('admin.reset')}
          </Button>
        )}
      </div>
    </Modal>
  );
}

function Decide({ s, stageId, table, send }: { s: TournamentState; stageId: string; table: TableView; send: Send }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const group = table.unresolved.find((g) => g.length > 1)!;
  const [order, setOrder] = useState(group);
  const move = (i: number, d: number) =>
    setOrder((o) => {
      const n = [...o];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  return (
    <Card title={t('admin.decide')}>
      <p className="mb-2 text-sm text-muted">{t('table.needsDecision')}</p>
      <p className="mb-2 text-sm">{t('admin.decideHint')}</p>
      <ol className="mb-3 space-y-1">
        {order.map((x, i) => (
          <li key={x} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5">
            <span className="flex-1 font-semibold">{teamName(s, x)}</span>
            <button type="button" aria-label="up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1 disabled:opacity-30">
              <ArrowUp size={16} />
            </button>
            <button type="button" aria-label="down" disabled={i === order.length - 1} onClick={() => move(i, 1)} className="p-1 disabled:opacity-30">
              <ArrowDown size={16} />
            </button>
          </li>
        ))}
      </ol>
      <Button
        onClick={async () => {
          const r = await send({ type: 'rank_decided', stageId, groupId: table.groupId, order });
          if (!r.ok) toast(err(r.error), 'error');
          return r.ok;
        }}
      >
        {t('common.save')}
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------- teams and config
async function saveConfig(s: TournamentState, config: unknown, send: Send) {
  return send({ type: 'config_set', config, regenerate: s.locked || undefined });
}

function Teams({ s, send }: { s: TournamentState; send: Send }) {
  // the editor restarts from the saved config after a draw is applied
  return (
    <div className="space-y-4">
      {!s.locked && <DrawTeams s={s} send={send} />}
      <TeamsEditor key={JSON.stringify(s.config.teams)} s={s} send={send} />
    </div>
  );
}

function TeamsEditor({ s, send }: { s: TournamentState; send: Send }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const [teams, setTeams] = useState(() => structuredClone(s.config.teams));
  const slots = s.config.slots;
  return (
    <div className="space-y-4">
      {s.locked && <Alert kind="warn">{t('admin.locked')}</Alert>}
      {teams.map((team, i) => (
        <Card key={team.id} title={team.id}>
          <div className="space-y-3">
            <Field id={`bt-team-${team.id}`} label={t('admin.teamName')}>
              <input id={`bt-team-${team.id}`} className={inputCls} value={team.name} onChange={(e) => setTeams((ts) => ts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            </Field>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {slots.map((slot) => (
                <label key={slot} className="block text-sm">
                  <span className="mb-1 block font-semibold">{slot}</span>
                  <input
                    className={cx(inputCls, 'min-h-10 text-sm')}
                    value={team.players[slot] ?? ''}
                    onChange={(e) => setTeams((ts) => ts.map((x, j) => (j === i ? { ...x, players: { ...x.players, [slot]: e.target.value } } : x)))}
                  />
                </label>
              ))}
            </div>
          </div>
        </Card>
      ))}
      <Button
        onClick={async () => {
          const r = await saveConfig(s, { ...s.config, teams }, send);
          if (r.ok) toast(t('admin.saved'), 'ok');
          else toast(err(r.error), 'error');
          return r.ok;
        }}
      >
        {s.locked ? t('admin.regenerate') : t('common.save')}
      </Button>
    </div>
  );
}

function ConfigEditor({ s, send }: { s: TournamentState; send: Send }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const [text, setText] = useState(() => JSON.stringify(s.config, null, 2));
  const check = useMemo(() => {
    try {
      const json = JSON.parse(text) as TournamentConfig;
      return { json, result: parseConfig(json, 'vi') };
    } catch (e) {
      return { json: null, result: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [text]);
  return (
    <div className="space-y-3">
      {s.locked && <Alert kind="warn">{t('admin.locked')}</Alert>}
      <textarea
        spellCheck={false}
        className="h-[60vh] w-full rounded-xl border border-line-strong bg-surface p-3 font-mono text-xs leading-relaxed"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={t('admin.tab.config')}
      />
      {'error' in check && check.error && <Alert kind="error">{t('admin.jsonError', { msg: check.error })}</Alert>}
      {check.result && !check.result.ok && (
        <Alert kind="error">
          <ul className="space-y-0.5 text-sm">
            {check.result.issues.map((i, k) => (
              <li key={k}>
                <code className="font-semibold">{i.path}</code>: {i.message}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {check.result?.ok && <Alert kind="ok">{t('admin.configOk')}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!check.result?.ok}
          onClick={async () => {
            const r = await saveConfig(s, check.json, send);
            if (r.ok) toast(t('admin.configSaved'), 'ok');
            else toast(err(r.error), 'error');
            return r.ok;
          }}
        >
          {s.locked ? t('admin.regenerate') : t('admin.saveConfig')}
        </Button>
        <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(text)}>
          {t('admin.copyJson')}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- access, event link, log
/**
 * One referee per match. Each row says who has the match; "Mã QR" makes a single-use code (and
 * shows it), "Email" gives the match to a Google account. Either one revokes the previous referee.
 */
function Access({ slug, s, data, reload }: { slug: string; s: TournamentState; data: AdminData; reload: () => Promise<void> }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const [qr, setQr] = useState<string | null>(null); // match whose code is on screen
  const [ask, setAsk] = useState<{ kind: 'qr' | 'email' | 'clear'; matchId: string } | null>(null);
  const [email, setEmail] = useState('');
  const byMatch = useMemo(() => new Map(data.referees.map((r) => [r.matchId, r])), [data.referees]);

  const post = async (body: Record<string, unknown>) => {
    try {
      await bt(api.admin(slug), { method: 'POST', body });
      await reload();
      return true;
    } catch (e) {
      toast(err(e), 'error');
      return false;
    }
  };
  const who = (r: RefereeInfo | undefined) => (!r ? null : r.email ?? (r.claimed ? t('admin.ref.qrBy', { name: r.name ?? '?' }) : null));
  const label = (id: string) => {
    const m = s.matches[id];
    return `${tieTitle(s, s.ties[m.tieId], t)} · ${m.code}`;
  };
  const newQr = async (matchId: string) => {
    if (await post({ action: 'ref_qr', matchId })) {
      setAsk(null);
      setQr(matchId);
      return true;
    }
    return false;
  };
  // While a code is on screen, watch for the scan (claims don't ping the tournament channel).
  const showing = qr ? byMatch.get(qr) : undefined;
  useEffect(() => {
    if (!qr || showing?.claimed) return;
    const id = setInterval(() => void reload(), 3000);
    return () => clearInterval(id);
  }, [qr, showing?.claimed, reload]);

  const current = ask ? byMatch.get(ask.matchId) : undefined;
  return (
    <div className="space-y-6">
      <Alert kind="info">{t('admin.ref.intro')}</Alert>
      {s.stages.map((st) => (
        <section key={st.id}>
          <h2 className="mb-2 font-bold">{st.name}</h2>
          <div className="settle space-y-3">
            {st.rounds.flatMap((r) =>
              r.tieIds.map((tid) => {
                const tie = s.ties[tid];
                return (
                  <div key={tid} className="rounded-2xl border border-line bg-surface p-3">
                    <p className="mb-2 text-sm font-semibold">
                      {tieTitle(s, tie, t)} · {courtName(s, tie.court)} · {sideName(s, tie, 'home', t)} {t('common.vs')} {sideName(s, tie, 'away', t)}
                    </p>
                    <ul className="divide-y divide-line">
                      {tie.matchIds.map((mid) => {
                        const m = s.matches[mid];
                        const r = byMatch.get(mid);
                        const w = who(r);
                        return (
                          <li key={mid} data-ref-row={mid} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[2.25rem_minmax(0,1fr)_auto]">
                            <span className="font-bold">{m.code}</span>
                            <span className="min-w-0 text-sm">
                              {w ? (
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  {r?.email ? <Mail size={14} aria-hidden /> : <QrCode size={14} aria-hidden />}
                                  <span className="truncate">{w}</span>
                                </span>
                              ) : r?.token ? (
                                <span className="text-warn">{t('admin.ref.qrWaiting')}</span>
                              ) : (
                                <span className="text-muted">{t('admin.ref.none')}</span>
                              )}
                            </span>
                            <span className="col-start-2 flex items-center gap-1.5 sm:col-start-auto [&_button]:whitespace-nowrap">
                              <Button size="sm" variant="secondary" icon={<QrCode size={16} />} onClick={() => (r?.token ? setQr(mid) : w ? setAsk({ kind: 'qr', matchId: mid }) : newQr(mid))}>
                                {r?.token ? t('admin.ref.showQr') : t('admin.ref.qr')}
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Mail size={16} />}
                                onClick={() => {
                                  setEmail(r?.email ?? '');
                                  setAsk({ kind: 'email', matchId: mid });
                                }}
                              >
                                {t('admin.ref.byEmail')}
                              </Button>
                              {r && (
                                <button type="button" aria-label={t('admin.ref.clear')} onClick={() => setAsk({ kind: 'clear', matchId: mid })} className="inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg">
                                  <X size={16} aria-hidden />
                                </button>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              }),
            )}
          </div>
        </section>
      ))}

      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask ? (ask.kind === 'email' ? t('admin.ref.emailTitle', { match: label(ask.matchId) }) : ask.kind === 'qr' ? t('admin.ref.newQr') : t('admin.ref.clearConfirm')) : ''}>
        {ask && (
          <div className="space-y-4">
            {who(current) && <Alert kind="warn">{t('admin.ref.replaceWarn', { who: who(current)! })}</Alert>}
            {!who(current) && current?.token && ask.kind !== 'clear' && <Alert kind="warn">{t('admin.ref.pendingWarn')}</Alert>}
            {ask.kind === 'email' ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                }}
              >
                <Field id="bt-ref-email" label={t('admin.ref.emailLabel')}>
                  <input id="bt-ref-email" type="email" autoComplete="off" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!email.trim()}
                  onClick={async () => {
                    const ok = await post({ action: 'ref_email', matchId: ask.matchId, email });
                    if (ok) {
                      toast(t('admin.ref.saved', { who: email.trim().toLowerCase() }), 'ok');
                      setAsk(null);
                    }
                    return ok;
                  }}
                >
                  {t('admin.ref.assign')}
                </Button>
              </form>
            ) : ask.kind === 'qr' ? (
              <Button className="w-full" icon={<QrCode size={18} />} onClick={() => newQr(ask.matchId)}>
                {t('admin.ref.newQr')}
              </Button>
            ) : (
              <Button
                variant="danger"
                className="w-full"
                onClick={async () => {
                  const ok = await post({ action: 'ref_clear', matchId: ask.matchId });
                  if (ok) {
                    toast(t('admin.ref.cleared'), 'ok');
                    setAsk(null);
                  }
                  return ok;
                }}
              >
                {t('admin.ref.clear')}
              </Button>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!qr} onClose={() => setQr(null)} title={qr ? t('admin.ref.qrTitle', { match: label(qr) }) : ''}>
        {qr && <QrPanel slug={slug} s={s} matchId={qr} info={showing} onNew={() => newQr(qr)} />}
      </Modal>
    </div>
  );
}

/** The code to scan, big enough to read from a phone held out at arm's length. */
function QrPanel({ slug, s, matchId, info, onNew }: { slug: string; s: TournamentState; matchId: string; info: RefereeInfo | undefined; onNew: () => Promise<boolean> }) {
  const t = useT();
  const toast = useToast();
  const [img, setImg] = useState<string | null>(null);
  const m = s.matches[matchId];
  const tie = s.ties[m.tieId];
  const url = info?.token ? `${location.origin}/badminton-tour/t/${slug}/ref?m=${encodeURIComponent(matchId)}&k=${info.token}` : null;
  useEffect(() => {
    let live = true;
    if (url) void qrDataUrl(url, 560).then((d) => live && setImg(d));
    return () => {
      live = false;
    };
  }, [url]);
  if (info?.claimed || info?.email) {
    return (
      <div className="tab-in space-y-4">
        <Alert kind="ok">{t('admin.ref.claimed', { name: info.email ?? info.name ?? '?' })}</Alert>
        <Button variant="secondary" className="w-full" icon={<QrCode size={18} />} onClick={onNew}>
          {t('admin.ref.newQr')}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm">
        {courtName(s, m.court)} · <b>{sideName(s, tie, 'home', t)}</b> {t('common.vs')} <b>{sideName(s, tie, 'away', t)}</b>
      </p>
      <div className="mx-auto grid aspect-square w-full max-w-80 place-items-center rounded-2xl bg-white p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL QR */}
        {img ? <img key={img} src={img} alt={t('admin.ref.qr')} className="tv-focus size-full" /> : <Spinner label="" />}
      </div>
      <p className="text-center text-sm text-muted">{t('admin.ref.qrNote')}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          className="whitespace-nowrap"
          onClick={async () => {
            if (!url) return false;
            await navigator.clipboard.writeText(url).catch(() => {});
            toast(t('admin.ref.copied'), 'ok');
            return true;
          }}
        >
          {t('admin.ref.copy')}
        </Button>
        <Button variant="secondary" className="whitespace-nowrap" icon={<QrCode size={18} />} onClick={onNew}>
          {t('admin.ref.newQr')}
        </Button>
      </div>
    </div>
  );
}

function EventTab({ slug, s, data, reload, send }: { slug: string; s: TournamentState; data: AdminData; reload: () => Promise<void>; send: Send }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const [confirm, setConfirm] = useState('');
  const router = useRouter();
  const post = async (body: unknown) => {
    try {
      await bt(api.admin(slug), { method: 'POST', body });
      await reload();
      toast(t('admin.saved'), 'ok');
      return true;
    } catch (e) {
      toast(err(e), 'error');
      return false;
    }
  };
  const allDone = s.order.every((id) => s.ties[id].status === 'done');
  return (
    <div className="space-y-4">
      <Card title={t('admin.link')}>
        <p className="mb-2 text-sm text-muted">{t('admin.linkHint')}</p>
        {data.link && <p className="mb-2 text-sm font-semibold">{t('admin.linked', { title: data.link.title, event: data.link.eventTitle })}</p>}
        <select className={inputCls} value={data.link?.id ?? ''} onChange={(e) => void post({ action: 'link', activityId: e.target.value || null })}>
          <option value="">{t('admin.linkNone')}</option>
          {data.linkable.map((a) => (
            <option key={a.id} value={a.id} disabled={a.taken}>
              {a.eventTitle} · {a.title} ({new Date(a.startsAt).toLocaleDateString('vi-VN')})
            </option>
          ))}
        </select>
      </Card>
      <Card title={s.status === 'finished' ? t('admin.reopen') : t('admin.finish')}>
        <p className="mb-3 text-sm text-muted">{t('admin.finishHint')}</p>
        {s.status === 'finished' ? (
          <Button variant="secondary" onClick={() => send({ type: 'tournament_reopened' })}>
            {t('admin.reopen')}
          </Button>
        ) : (
          <Button variant="success" disabled={!allDone} onClick={() => send({ type: 'tournament_finished' })}>
            {t('admin.finish')}
          </Button>
        )}
      </Card>
      <Card title={t('admin.delete')}>
        <p className="mb-2 text-sm text-muted">{t('admin.deleteHint', { slug })}</p>
        <div className="flex gap-2">
          <input className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label={t('admin.delete')} />
          <Button
            variant="danger"
            disabled={confirm !== slug}
            onClick={async () => {
              const ok = await post({ action: 'delete', confirm });
              if (ok) router.push('/badminton-tour');
              return ok;
            }}
          >
            {t('admin.delete')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

function Log({ data }: { data: AdminData }) {
  return (
    <ol className="space-y-1 text-sm">
      {data.log.map((e) => (
        <li key={e.seq} className="log-in grid grid-cols-[3rem_1fr] gap-2 rounded-lg bg-surface px-3 py-1.5">
          <span className="text-muted">#{e.seq}</span>
          <span className="min-w-0">
            <b>{e.type}</b> <span className="text-muted">· {e.actor} · {new Date(e.at).toLocaleString('vi-VN')}</span>
            <code className="block truncate text-xs text-muted">{JSON.stringify({ ...e.event, type: undefined })}</code>
          </span>
        </li>
      ))}
    </ol>
  );
}
