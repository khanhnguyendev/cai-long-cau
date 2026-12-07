/** className joiner. Plain module (no 'use client') so server components can call it too. */
export function cx(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(' ');
}
