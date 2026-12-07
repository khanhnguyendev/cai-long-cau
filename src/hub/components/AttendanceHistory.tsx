import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import type { PersonHistory } from '../types';
import { formatDate } from '../format';
import { Avatar } from './Avatar';

/** An event that counts toward attendance (attendees visible and someone was recorded). */
export interface CountedEvent {
  slug: string;
  title: string;
  startsAt: string;
}

/** Dots shown per member: the most recent sessions, oldest → newest. */
const TRAIL = 12;

/**
 * Members grouped by how many sessions they came to, as a grid of cards. Each card carries a dot
 * trail (filled = came) and opens, via native <details>, to the list of events it links to.
 */
export function AttendanceHistory({ people, events }: { people: PersonHistory[]; events: CountedEvent[] }) {
  if (!people.length) return <p className="text-muted">Chưa có ai được ghi nhận tham dự.</p>;

  const total = events.length;
  const trail = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(-TRAIL);
  const groups = new Map<number, PersonHistory[]>();
  for (const p of people) groups.set(p.events.length, [...(groups.get(p.events.length) ?? []), p]);
  const tiers = [...groups.entries()].sort((a, b) => b[0] - a[0]);
  const avg = people.reduce((s, p) => s + p.events.length, 0) / people.length;

  return (
    <div className="settle flex flex-col gap-7">
      <dl className="grid grid-cols-3 gap-2">
        <Stat label="thành viên" value={people.length} />
        <Stat label="buổi đã diễn ra" value={total} />
        <Stat label="buổi / người" value={avg.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} />
      </dl>

      {tiers.map(([count, members]) => (
        <section key={count} className="flex flex-col gap-3">
          <h3 className="flex items-baseline gap-2 px-1">
            <span className="font-title text-base">{tierLabel(count, total)}</span>
            <span className="text-sm text-muted tabular">{members.length} người</span>
          </h3>
          <ul className="reveal-all grid grid-cols-1 items-start gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((p) => (
              <MemberCard key={p.id} person={p} trail={trail} total={total} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function tierLabel(count: number, total: number) {
  return total > 1 && count >= total ? `Có mặt đủ ${total} buổi` : `${count} buổi`;
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl bg-surface-2/70 px-3 py-3.5 sm:px-4">
      <dt className="order-2 truncate text-xs text-muted sm:text-sm">{label}</dt>
      <dd className="order-1 font-title text-2xl leading-none tabular">{value}</dd>
    </div>
  );
}

function MemberCard({ person, trail, total }: { person: PersonHistory; trail: CountedEvent[]; total: number }) {
  const came = new Set(person.events.map((e) => e.slug));
  return (
    <li>
      <details className="group rounded-2xl border border-line bg-surface transition-colors duration-200 hover:border-line-strong open:bg-surface-2/50">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <Avatar name={person.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{person.name}</span>
            {trail.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1" aria-hidden>
                {trail.map((e) => (
                  <span
                    key={e.slug}
                    title={`${formatDate(e.startsAt)} · ${e.title}`}
                    className={`size-2 rounded-full ${came.has(e.slug) ? 'bg-primary' : 'ring-1 ring-inset ring-line-strong'}`}
                  />
                ))}
              </span>
            )}
          </span>
          <span className="shrink-0 leading-none">
            <span className="font-title text-lg tabular">{person.events.length}</span>
            {total > 0 && <span className="text-xs text-muted tabular">/{total}</span>}
            <span className="sr-only"> buổi đã tham dự</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </summary>
        <ul className="mx-3 flex flex-col border-t border-line py-1">
          {person.events.map((e) => (
            <li key={e.slug}>
              <Link href={`/events/${e.slug}`} className="flex min-h-11 items-center gap-3 text-sm hover:text-primary">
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
  );
}
