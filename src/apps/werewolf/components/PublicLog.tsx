'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowRight, Crown, Info, Moon, Skull, Sparkles, Sun, Trophy, VoteIcon } from 'lucide-react';
import type { PublicView } from '@/apps/werewolf/engine/projections';
import { ROLES } from '@/apps/werewolf/engine/roles';
import { ballotsOf, phaseName, toneOf, tokenize, type LogTone } from '@/apps/werewolf/client/logFormat';
import { TEAM_STYLE } from '@/apps/werewolf/components/roleUi';
import { cx } from '@/platform/ui/ui';

export const TONE: Record<LogTone, { Icon: typeof Skull; tile: string; row?: string; label: string }> = {
  death: { Icon: Skull, tile: 'bg-danger/15 text-danger-fg', row: 'bg-danger/[0.07]', label: 'Có người chết' },
  win: { Icon: Trophy, tile: 'bg-moon/20 text-moon', row: 'bg-moon/10', label: 'Kết thúc ván' },
  captain: { Icon: Crown, tile: 'bg-warn/15 text-warn', label: 'Đội Trưởng' },
  vote: { Icon: VoteIcon, tile: 'bg-primary/15 text-primary', label: 'Bỏ phiếu' },
  night: { Icon: Moon, tile: 'bg-surface-3 text-muted', label: 'Ban đêm' },
  calm: { Icon: Sun, tile: 'bg-ok/15 text-ok', label: 'Bình yên' },
  reveal: { Icon: Sparkles, tile: 'bg-solo/15 text-solo', label: 'Năng lực' },
  info: { Icon: Info, tile: 'bg-surface-3 text-muted', label: 'Thông tin' },
};

/** One log line with names in bold and role names as team badges. `huge` sizes the badges for the TV spotlight. */
export function Line({ text, names, big, huge }: { text: string; names: string[]; big?: boolean; huge?: boolean }) {
  return (
    <>
      {tokenize(text, names).map((p, i) => {
        if (p.kind === 'name') return <strong key={i} className="font-semibold text-fg">{p.text}</strong>;
        if (p.kind === 'role') {
          const t = TEAM_STYLE[ROLES[p.role].team];
          return (
            <span key={i} className={cx('mx-0.5 inline-flex items-center gap-1 rounded-lg border px-1.5 align-[0.08em] font-semibold leading-snug', t.cls, huge ? 'mx-1.5 gap-2 rounded-2xl border-2 px-3 align-[0.12em] text-[0.62em]' : big ? 'text-base' : 'text-xs')}>
              <t.Icon className={huge ? 'size-[0.9em]' : big ? 'size-4' : 'size-3'} aria-hidden />
              {p.text}
            </span>
          );
        }
        return <span key={i}>{p.text}</span>;
      })}
    </>
  );
}

/** One ballot, "A → B". Quiet for blank / no vote, tinted for Sống / Chết. */
export function BallotChip({ from, to, big }: { from: string; to: string; big?: boolean }) {
  const quiet = to === 'không bỏ phiếu' || to === 'phiếu trắng' || to === 'trắng';
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-0.5 ring-1 ring-inset ring-line', big ? 'text-base' : 'text-xs')}>
      <span className="font-semibold text-fg">{from}</span>
      <ArrowRight className={cx('shrink-0 text-muted', big ? 'size-4' : 'size-3')} aria-label="bầu" />
      <span className={cx(quiet ? 'text-muted' : to === 'Chết' ? 'font-semibold text-danger-fg' : to === 'Sống' ? 'font-semibold text-ok' : 'font-semibold text-fg')}>{to}</span>
    </span>
  );
}

function Ballots({ text, big }: { text: string; big?: boolean }) {
  const items = ballotsOf(text)!;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="block">
        <span className="text-muted">Chi tiết phiếu</span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {items.map((b, i) => (
            <BallotChip key={i} from={b.from} to={b.to} big={big} />
          ))}
        </span>
      </span>
    </>
  );
}

/**
 * Public log, oldest first like a chat, grouped by phase, in its own scroller that stays pinned to the newest line
 * (unless the reader has scrolled up). Each line gets a tone icon; names are bold, roles are team badges.
 */
export function PublicLog({ v, big, limit = 30, className }: { v: PublicView; big?: boolean; limit?: number; className?: string }) {
  const items = v.log.slice(-limit);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const seen = useRef(0);
  const last = items[items.length - 1]?.t ?? 0;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !pinned.current) return;
    const first = seen.current === 0;
    seen.current = last;
    el.scrollTo({ top: el.scrollHeight, behavior: first || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [last, items.length]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onScroll = () => {
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const names = v.seats.map((s) => s.name);

  const groups: { at: string; items: typeof items }[] = [];
  for (const e of items) {
    const g = groups[groups.length - 1];
    if (g && g.at === e.at) g.items.push(e);
    else groups.push({ at: e.at, items: [e] });
  }

  return (
    <div ref={box} className={cx('flex flex-col gap-4 overflow-y-auto overscroll-contain', className)} aria-label="Nhật ký công khai" tabIndex={0}>
      {!items.length && <p className={cx('text-muted', big ? 'text-base xl:text-xl' : 'text-sm')}>Chưa có sự kiện.</p>}
      {groups.map((g, gi) => {
        const night = g.at.startsWith('N');
        return (
          <section key={`${g.at}-${gi}`} className="flex flex-col gap-1">
            <h3 className={cx('flex items-center gap-1.5 font-title text-muted', big ? 'text-sm xl:text-lg' : 'text-xs')}>
              {night ? <Moon className={big ? 'size-5' : 'size-3.5'} aria-hidden /> : g.at.startsWith('D') ? <Sun className={big ? 'size-5' : 'size-3.5'} aria-hidden /> : null}
              {phaseName(g.at)}
            </h3>
            <ol className="flex flex-col gap-0.5">
              {g.items.map((e, i) => {
                const tone = toneOf(e.text);
                const T = TONE[tone];
                const ballots = ballotsOf(e.text);
                return (
                  <li key={`${e.t}-${i}`} className={cx('log-in flex items-start rounded-xl', big ? 'gap-2.5 px-1.5 py-1.5 text-base xl:gap-3 xl:px-2 xl:py-2 xl:text-xl' : 'gap-2.5 px-1.5 py-1.5 text-sm', T.row)}>
                    <span className={cx('grid shrink-0 place-items-center rounded-lg', T.tile, big ? 'size-7 xl:size-9' : 'size-6')} title={T.label}>
                      <T.Icon className={big ? 'size-4 xl:size-5' : 'size-3.5'} aria-hidden />
                      <span className="sr-only">{T.label}: </span>
                    </span>
                    <p className={cx('min-w-0 flex-1 leading-snug text-fg/85', big ? 'pt-1' : 'pt-0.5', (tone === 'death' || tone === 'win') && 'font-medium text-fg')}>
                      {ballots ? <Ballots text={e.text} big={big} /> : <Line text={e.text} names={names} big={big} />}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
