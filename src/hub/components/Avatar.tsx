import { cx } from '@/platform/ui/cx';
import { hueOf, initials } from '../format';

/** Initials avatar with a stable colour per name (decorative: the name is always shown next to it). */
export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md'; className?: string }) {
  const h = hueOf(name);
  return (
    <span
      aria-hidden
      className={cx(
        'inline-grid shrink-0 place-items-center rounded-full font-bold text-white ring-2 ring-bg',
        size === 'sm' ? 'size-7 text-[11px]' : 'size-10 text-sm',
        className,
      )}
      style={{ background: `hsl(${h} 45% 38%)` }}
    >
      {size === 'sm' ? initials(name).slice(0, 1) : initials(name)}
    </span>
  );
}

export function AvatarStack({ names, max = 5 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((n, i) => (
        <Avatar key={`${n}-${i}`} name={n} size="sm" className={i ? '-ml-2' : ''} />
      ))}
      {rest > 0 && <span className="-ml-2 inline-grid size-7 place-items-center rounded-full bg-surface-3 text-[11px] font-bold text-fg ring-2 ring-bg">+{rest}</span>}
    </span>
  );
}
