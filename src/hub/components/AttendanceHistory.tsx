import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import type { PersonHistory } from '../types';
import { formatDate } from '../format';
import { Avatar } from './Avatar';

/** Per-member attendance history. Native <details> so it works without JS and with keyboard/screen readers. */
export function AttendanceHistory({ people, totalEvents }: { people: PersonHistory[]; totalEvents: number }) {
  if (!people.length) return <p className="text-muted">Chưa có ai được ghi nhận tham dự.</p>;
  const max = people[0]?.events.length ?? 1;
  return (
    <ul className="flex flex-col gap-2">
      {people.map((p, i) => (
        <li key={p.id}>
          <details className="group rounded-2xl border border-line bg-surface open:bg-surface-2">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
              <span className="w-5 text-right text-sm font-bold text-muted tabular">{i + 1}</span>
              <Avatar name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(p.events.length / max) * 100}%` }} />
                </span>
              </span>
              <span className="text-sm font-semibold tabular">
                {p.events.length}
                <span className="font-normal text-muted">/{totalEvents}</span>
                <span className="sr-only"> sự kiện</span>
              </span>
              <ChevronDown className="size-5 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <ul className="flex flex-col border-t border-line px-4 py-2">
              {p.events.map((e) => (
                <li key={e.slug}>
                  <Link href={`/events/${e.slug}`} className="flex min-h-11 items-center gap-3 rounded-lg text-sm hover:text-moon">
                    <time dateTime={e.startsAt} className="w-20 shrink-0 text-muted tabular">
                      {formatDate(e.startsAt)}
                    </time>
                    <span className="min-w-0 flex-1 truncate">{e.title}</span>
                    {e.note && <span className="shrink-0 rounded-full bg-moon/15 px-2 py-0.5 text-xs font-semibold text-moon">{e.note}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
