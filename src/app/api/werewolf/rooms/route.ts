import { T } from '@/apps/werewolf/server/tables';
import { createGame } from '@/apps/werewolf/engine/game';
import { suggestDeck } from '@/apps/werewolf/engine/deck';
import { HttpError, requireUid } from '@/platform/server/auth';
import { handle, json, readBody } from '@/platform/server/http';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';
import { getSessionUser } from '@/platform/server/userSession';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEMO_NAMES = ['Minh', 'Thảo', 'Tuấn', 'Linh', 'Quân', 'Mai', 'Phúc', 'Ngọc'];

function code(): string {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
}

/** Who may create a room here: the Google account signed in on this browser, if any. */
export async function GET() {
  return handle(async () => {
    const user = await getSessionUser();
    return json({ email: user?.email ?? null });
  });
}

/**
 * Create a room (or a demo room with bots). The caller becomes its GM.
 * Creating needs a Google account (any): the game itself still runs on the per-device anonymous
 * session, so players and the TV never sign in.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const uid = await requireUid(req);
    const body = await readBody<{ nightMode?: string; demo?: boolean }>(req);
    const nightMode = body.nightMode === 'auto' ? 'auto' : 'manual';
    const demo = body.demo === true;
    if (!(await getSessionUser())) throw new HttpError(401, 'Đăng nhập Google để tạo phòng.');
    const state = createGame({ nightMode });
    if (demo) {
      DEMO_NAMES.forEach((name, i) => state.seats.push({ id: i + 1, name, bot: true, role: null, originalRole: null, alive: true, wolfSide: false }));
      state.nextSeatId = DEMO_NAMES.length + 1;
      state.deck = suggestDeck('basic', DEMO_NAMES.length);
    }
    const db = supabaseAdmin();
    for (let i = 0; i < 5; i++) {
      const c = code();
      const { data, error } = await db
        .from(T.rooms)
        .insert({ code: c, gm_uid: uid, is_demo: demo, state })
        .select('id, code')
        .single();
      if (error) {
        if (error.code === '23505') continue; // duplicate code
        throw new HttpError(500, 'Không tạo được phòng.');
      }
      const m = await db.from(T.members).insert({ room_id: data.id, uid, kind: 'gm' });
      if (m.error) throw new HttpError(500, 'Không tạo được phòng.');
      return json({ code: data.code });
    }
    throw new HttpError(500, 'Không tạo được mã phòng.');
  });
}
