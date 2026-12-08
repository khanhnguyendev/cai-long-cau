import 'server-only';
import { HttpError } from '@/platform/server/auth';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { broadcast } from '@/platform/server/realtime';
import { writeActivityResult } from '@/platform/server/activityLinks';
import { applyEvent, derive, foldEvents, validateEvent, type Log, type Role, type TourEvent, type TournamentState } from '../engine';
import { topics } from '../topics';
import { APP_ID, T } from './tables';

export interface TournamentRow {
  id: string;
  slug: string;
  title: string;
  status: 'setup' | 'live' | 'finished';
  head_seq: number;
  referee_secret: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StoredEvent {
  seq: number;
  type: string;
  payload: TourEvent;
  actor: string;
  created_at: string;
}

const ROW = 'id,slug,title,status,head_seq,referee_secret,created_by,created_at,updated_at';
const PAGE = 1000; // PostgREST max rows per request

export const normSlug = (s: string) => s.trim().toLowerCase().slice(0, 60);

export async function loadRow(slug: string): Promise<TournamentRow> {
  const { data, error } = await supabaseAdmin().from(T.tournaments).select(ROW).eq('slug', normSlug(slug)).maybeSingle();
  if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  if (!data) throw new HttpError(404, 'Không tìm thấy giải.');
  return data as TournamentRow;
}

export async function listTournaments() {
  const { data, error } = await supabaseAdmin().from(T.tournaments).select('id,slug,title,status,created_at').order('created_at', { ascending: false }).limit(200);
  if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  return (data ?? []) as Pick<TournamentRow, 'id' | 'slug' | 'title' | 'status' | 'created_at'>[];
}

/**
 * Per-instance cache of event logs. Events are append-only, so a cached prefix never goes
 * stale: we only fetch rows after the last cached seq.
 */
const logCache = new Map<string, StoredEvent[]>();

async function loadEvents(row: TournamentRow): Promise<StoredEvent[]> {
  const cached = logCache.get(row.id) ?? [];
  let have = cached.length ? cached[cached.length - 1].seq : 0;
  if (have > row.head_seq) {
    // tournament was recreated under the same id (should not happen): start over
    logCache.delete(row.id);
    return loadEvents(row);
  }
  const out = [...cached];
  while (have < row.head_seq) {
    const { data, error } = await supabaseAdmin()
      .from(T.events)
      .select('seq,type,payload,actor,created_at')
      .eq('tournament_id', row.id)
      .gt('seq', have)
      .order('seq')
      .limit(PAGE);
    if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
    if (!data?.length) break;
    out.push(...(data as StoredEvent[]));
    have = out[out.length - 1].seq;
  }
  logCache.set(row.id, out);
  return out;
}

export interface Loaded {
  row: TournamentRow;
  events: StoredEvent[];
  log: Log;
  state: TournamentState;
}

/** Row + log + derived state; state is null until the first config_set (a tournament being created). */
async function loadLog(slug: string): Promise<Omit<Loaded, 'state'> & { state: TournamentState | null }> {
  const row = await loadRow(slug);
  const events = await loadEvents(row);
  const log = foldEvents(events.map((e) => e.payload));
  return { row, events, log, state: derive(log) };
}

export async function loadTournament(slug: string): Promise<Loaded> {
  const t = await loadLog(slug);
  if (!t.state) throw new HttpError(500, 'Giải chưa có cấu hình hợp lệ.');
  return { ...t, state: t.state };
}

/** The public view: everything a tournament shows is public (no referee tokens, no actors). */
export function publicView(t: { row: TournamentRow; state: TournamentState }) {
  return { id: t.row.id, slug: t.row.slug, v: t.row.head_seq, state: t.state };
}
export type PublicView = ReturnType<typeof publicView>;

export type AppendResult = { ok: true; view: PublicView } | { ok: false; error: string };

/** Validate and append one event (compare-and-swap on head_seq, retried on a clash), then ping screens. */
export async function appendEvent(slug: string, ev: TourEvent, actor: string, role: Role): Promise<AppendResult> {
  for (let attempt = 0; attempt < 5; attempt++) {
    // Not loadTournament: the first event (config_set) is appended to a tournament with no state yet.
    const t = await loadLog(slug);
    const err = validateEvent(t.log, t.state, ev, role);
    if (err) return { ok: false, error: err };
    applyEvent(t.log, ev);
    const next = derive(t.log)!;
    const { data: seq, error } = await supabaseAdmin().rpc('badminton_tour_append', {
      p_tournament: t.row.id,
      p_expected: t.row.head_seq,
      p_type: ev.type,
      p_payload: ev,
      p_actor: actor.slice(0, 200),
      p_status: next.status,
      p_title: ev.type === 'config_set' ? next.config.meta.name.slice(0, 120) : null,
    });
    if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
    if (seq === null) continue; // someone appended first: reload and re-validate
    const row = { ...t.row, head_seq: seq as number, status: next.status };
    logCache.set(row.id, [...t.events, { seq: row.head_seq, type: ev.type, payload: ev, actor, created_at: new Date().toISOString() }]);
    await ping(row);
    await afterAppend(row, ev, next);
    return { ok: true, view: publicView({ row, state: next }) };
  }
  return { ok: false, error: 'conflict' };
}

async function ping(row: TournamentRow) {
  try {
    await broadcast([{ topic: topics.tournament(row.id), event: 'v', payload: { v: row.head_seq }, private: true }]);
  } catch (e) {
    console.error('badminton-tour ping failed', e); // screens still catch up through the poll fallback
  }
}

/** Side effects outside the log: the podium goes to the linked hub activity. */
async function afterAppend(row: TournamentRow, ev: TourEvent, state: TournamentState) {
  if (ev.type !== 'tournament_finished' && ev.type !== 'tournament_reopened') return;
  try {
    await writeActivityResult(APP_ID, row.id, ev.type === 'tournament_finished' ? podiumLine(state) : null);
  } catch (e) {
    console.error('badminton-tour activity result failed', e);
  }
}

export function podiumLine(state: TournamentState): string | null {
  const name = (id: string) => state.config.teams.find((t) => t.id === id)?.name ?? id;
  const p = state.podium;
  if (!p.length) return null;
  const label = ['Vô địch', 'Á quân', 'Hạng 3', 'Hạng 4'];
  return p
    .slice(0, 3)
    .map((x) => `${label[x.place - 1] ?? `Hạng ${x.place}`}: ${name(x.team)}`)
    .join(' · ');
}

/** Create a tournament from a validated config: the header row, then its first event. */
export async function createTournament(slug: string, config: unknown, title: string, actor: string): Promise<TournamentRow> {
  const { data, error } = await supabaseAdmin()
    .from(T.tournaments)
    .insert({ slug: normSlug(slug), title: title.slice(0, 120), created_by: actor })
    .select(ROW)
    .single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Đường dẫn này đã có giải khác.');
    if (error.code === '23514') throw new HttpError(400, 'Đường dẫn chỉ gồm chữ thường, số và dấu "-".');
    throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  }
  const row = data as TournamentRow;
  // Never leave a header row without its config: remove it if the first append fails or throws.
  const drop = () => supabaseAdmin().from(T.tournaments).delete().eq('id', row.id);
  let r: AppendResult;
  try {
    r = await appendEvent(row.slug, { type: 'config_set', config }, actor, 'admin');
  } catch (e) {
    await drop();
    throw e;
  }
  if (!r.ok) {
    await drop();
    throw new HttpError(400, r.error);
  }
  return row;
}

export async function deleteTournament(id: string) {
  const { error } = await supabaseAdmin().from(T.tournaments).delete().eq('id', id);
  if (error) throw new HttpError(500, 'Lỗi cơ sở dữ liệu.');
  logCache.delete(id);
}
