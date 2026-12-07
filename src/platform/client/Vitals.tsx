'use client';
import { SpeedInsights } from '@vercel/speed-insights/next';

/**
 * Real-user Web Vitals (LCP, INP, CLS…) from people's own phones, in Vercel → Speed Insights.
 * Query strings are dropped before sending (check-in tokens, sign-in codes). No-op outside Vercel.
 */
export function Vitals() {
  return (
    <SpeedInsights
      beforeSend={(e) => {
        const u = new URL(e.url);
        u.search = '';
        u.hash = '';
        return { ...e, url: u.toString() };
      }}
    />
  );
}
