import { connection } from 'next/server';
import { EXPIRE_JOBS } from '@/apps/cron';
import { handle, json } from '@/platform/server/http';
import { supabaseAdmin } from '@/platform/server/supabaseAdmin';

/** Daily cron (vercel.json): runs every app's cleanup function in the shared database. */
export async function GET(req: Request) {
  await connection(); // per request only: never prerender (the secret check must run at request time)
  return handle(async () => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401);
    const results: Record<string, number | string> = {};
    let failed = false;
    for (const job of EXPIRE_JOBS) {
      const { data, error } = await supabaseAdmin().rpc(job.rpc);
      if (error) failed = true;
      results[job.app] = error ? `error: ${error.message}` : (data as number);
    }
    return json({ deleted: results }, failed ? 500 : 200);
  });
}
