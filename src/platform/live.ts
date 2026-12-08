/**
 * Something happening right now, shown in the hub's "Đang diễn ra" block. Each app (and the hub's
 * events) produces its own items; src/apps/live.ts gathers them.
 */
export interface LiveItem {
  /** Unique across all sources, e.g. "werewolf:ABC123". */
  key: string;
  kind: 'event' | 'werewolf' | 'badminton-tour';
  title: string;
  /** One short line under the title (phase, players, place…). */
  detail: string;
  href: string;
  /** Label of the action, e.g. "Vào phòng". */
  cta: string;
  /** For ordering: when it started or last moved. */
  at: string;
}
