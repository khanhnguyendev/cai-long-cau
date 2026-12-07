import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Rotating QR check-in codes. The admin's screen shows a new code every minute; a code stays
 * valid for VALID_MINUTES so a slow first Google sign-in after scanning still succeeds, while a
 * photo of the QR stops working soon after. Signed with the event's own checkin_secret.
 */
export const STEP_MS = 60_000;
export const VALID_MINUTES = 10;

const sig = (secret: string, eventId: string, step: number) =>
  createHmac('sha256', secret).update(`clc-checkin:${eventId}:${step}`).digest('base64url').slice(0, 22);

export function makeToken(secret: string, eventId: string, now = Date.now()): string {
  const step = Math.floor(now / STEP_MS);
  return `${step.toString(36)}.${sig(secret, eventId, step)}`;
}

export function verifyToken(secret: string, eventId: string, token: string, now = Date.now()): boolean {
  const m = /^([0-9a-z]{1,12})\.([A-Za-z0-9_-]{22})$/.exec(token);
  if (!m) return false;
  const step = parseInt(m[1], 36);
  const cur = Math.floor(now / STEP_MS);
  if (!Number.isSafeInteger(step) || step > cur + 1 || cur - step >= VALID_MINUTES) return false;
  const a = Buffer.from(m[2]);
  const b = Buffer.from(sig(secret, eventId, step));
  return a.length === b.length && timingSafeEqual(a, b);
}
