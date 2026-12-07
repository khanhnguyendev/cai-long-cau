import 'server-only';

/**
 * Cleanup jobs run by the shared daily cron (/api/cron/expire). Each entry is a Postgres
 * function in the shared database (security definer, returns the number of rows removed).
 */
export const EXPIRE_JOBS: { app: string; rpc: string }[] = [{ app: 'werewolf', rpc: 'werewolf_expire' }];
