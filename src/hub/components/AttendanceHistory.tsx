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
    <ol className="settle reveal-all flex flex-col gap-1">
      {people.map((p, i) => (
        <li key={p.id}>
          <details className="group rounded-2xl transition-colors duration-200 open:bg-surface-2/70">
            <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-150 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              <span className={`w-6 text-right text-sm font-semibold tabular ${i < 3 ? 'text-primary' : 'text-muted'}`}>{i + 1}</span>
              <Avatar name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <span className="bar-grow block h-full rounded-full bg-primary" style={{ width: `${(p.events.length / max) * 100}%` }} />
                </span>
              </span>
              <span className="font-title tabular">
                {p.events.length}
                <span className="text-sm font-normal text-muted">/{totalEvents}</span>
                <span className="sr-only"> sự kiện</span>
              </span>
              <ChevronDown className="size-5 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <ul className="flex flex-col px-2 pb-2 pl-[4.25rem]">
              {p.events.map((e) => (
                <li key={e.slug}>
                  <Link href={`/events/${e.slug}`} className="flex min-h-11 items-center gap-3 rounded-lg text-sm hover:text-primary">
                    <time dateTime={e.startsAt} className="w-20 shrink-0 text-muted tabular">
                      {formatDate(e.startsAt)}
                    </time>
                    <span className="min-w-0 flex-1 truncate font-medium">{e.title}</span>
                    {e.note && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{e.note}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}
