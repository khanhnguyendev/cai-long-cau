import { handle, json, readBody } from '@/platform/server/http';
import { HttpError } from '@/platform/server/auth';
import { parseConfig, presetConfig } from '@/apps/badminton-tour/engine';
import { createTournament, listTournaments } from '@/apps/badminton-tour/server/store';
import { requireAdminCaller } from '@/apps/badminton-tour/server/access';
import { getAdminUser } from '@/platform/server/admin';

export async function GET() {
  return handle(async () => {
    const [tournaments, admin] = await Promise.all([listTournaments(), getAdminUser()]);
    return json({ tournaments, admin: !!admin });
  });
}

/** Create a tournament from a preset or a full config (admin). */
export async function POST(req: Request) {
  return handle(async () => {
    const caller = await requireAdminCaller();
    const body = await readBody<{ slug?: string; preset?: string; config?: unknown }>(req, 200_000);
    const config = body.config ?? (body.preset ? presetConfig(body.preset) : null);
    if (!config) throw new HttpError(400, 'Chọn một mẫu giải hoặc gửi cấu hình.');
    const parsed = parseConfig(config, 'vi');
    if (!parsed.ok) return json({ error: 'config_invalid', issues: parsed.issues }, 400);
    if (!body.slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(body.slug)) throw new HttpError(400, 'Đường dẫn chỉ gồm chữ thường, số và dấu "-".');
    const row = await createTournament(body.slug, config, parsed.config.meta.name, caller.actor);
    return json({ slug: row.slug, id: row.id }, 201);
  });
}
