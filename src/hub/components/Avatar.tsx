import { Avatar as Disc } from '@/platform/ui/ui';

/** A person: soft disc tinted by name (decorative, the name is always shown next to it). */
export function Avatar({ name, size = 'md', className }: { name: string; size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  return <Disc name={name} size={size} className={className} />;
}

/** Overlapping faces of the people who came. */
export function AvatarStack({ names, max = 5 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((n, i) => (
        <Disc key={`${n}-${i}`} name={n} size="xs" className={`ring-2 ring-bg ${i ? '-ml-1.5' : ''}`} />
      ))}
      {rest > 0 && (
        <span className="avatar -ml-1.5 size-6 text-[10px] ring-2 ring-bg" data-empty aria-hidden>
          +{rest}
        </span>
      )}
    </span>
  );
}
