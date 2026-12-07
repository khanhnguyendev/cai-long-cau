import { Clock, ExternalLink, HandHeart, MapPin, Moon, Sparkles, Trophy, Wine, type LucideIcon } from 'lucide-react';
import { formatActivityTime } from '../format';
import type { ActivityKind, ActivityView } from '../types';

export const ACTIVITY_ICON: Record<ActivityKind, LucideIcon> = {
  badminton: Trophy,
  gala: Wine,
  game: Moon,
  charity: HandHeart,
  other: Sparkles,
};

/** "Các hoạt động" on the event page: one row per part of the event, in order. */
export function ActivityList({ activities }: { activities: ActivityView[] }) {
  return (
    <ol className="flex flex-col">
      {activities.map((a, i) => {
        const Icon = ACTIVITY_ICON[a.kind];
        return (
          <li key={a.id} className="relative flex gap-4 pb-6 last:pb-0">
            {/* the thread joining one activity to the next */}
            {i < activities.length - 1 && <span aria-hidden className="absolute left-5 top-11 bottom-1 w-px -translate-x-1/2 bg-line" />}
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-fg/80" aria-hidden>
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1 pt-1.5">
              <h3 className="font-title text-[1.0625rem] leading-tight">{a.title}</h3>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1.5 tabular">
                  <Clock className="size-4 shrink-0" aria-hidden />
                  <time dateTime={a.startsAt}>{formatActivityTime(a.startsAt, a.endsAt)}</time>
                </span>
                {a.locationName && (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <MapPin className="size-4 shrink-0" aria-hidden />
                    {a.locationUrl ? (
                      <a
                        href={a.locationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
                      >
                        {a.locationName}
                        <ExternalLink className="size-3.5" aria-hidden />
                        <span className="sr-only">(mở bản đồ)</span>
                      </a>
                    ) : (
                      <span>{a.locationName}</span>
                    )}
                  </span>
                )}
              </p>
              {a.result && <p className="mt-2 inline-block rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-semibold text-primary">{a.result}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
