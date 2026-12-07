'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api } from '@/platform/client/api';
import { cx, inputCls } from '@/platform/ui/ui';

const TAGS = [
  { v: 'wolf', label: 'Nghi sói', cls: 'border-wolf/50 bg-wolf/15 text-wolf' },
  { v: 'trust', label: 'Tin tưởng', cls: 'border-village/50 bg-village/15 text-village' },
  { v: 'unsure', label: 'Chưa rõ', cls: 'border-line bg-surface-3 text-fg' },
] as const;

interface NoteData {
  tags: Record<string, string>;
  guess: Record<string, string>;
  text: string;
}

/** Private notes — stored server-side, readable only by this device's seat (or the GM). */
export function Notes({ code, as, seat, seats }: { code: string; as: 'gm' | 'player'; seat: number | null; seats: { id: number; name: string; alive: boolean }[] }) {
  const [data, setData] = useState<NoteData>({ tags: {}, guess: {}, text: '' });
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'loading'>('loading');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qs = `as=${as}${seat !== null ? `&seat=${seat}` : ''}`;

  useEffect(() => {
    api<{ body: string }>(`/api/werewolf/rooms/${code}/notes?${qs}`)
      .then((r) => {
        try {
          const d = JSON.parse(r.body || '{}');
          setData({ tags: d.tags ?? {}, guess: d.guess ?? {}, text: d.text ?? '' });
        } catch {
          setData({ tags: {}, guess: {}, text: r.body });
        }
      })
      .catch(() => {})
      .finally(() => setState('idle'));
  }, [code, qs]);

  const save = (next: NoteData) => {
    setData(next);
    setState('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        await api(`/api/werewolf/rooms/${code}/notes`, { method: 'PUT', body: { as, seat: seat ?? undefined, body: JSON.stringify(next) } });
        setState('saved');
      } catch {
        setState('idle');
      }
    }, 600);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">Chỉ bạn nhìn thấy ghi chú này.</p>
        <span className="flex items-center gap-1 text-xs text-muted" aria-live="polite">
          {state === 'saving' && <><Loader2 className="size-3 animate-spin" aria-hidden /> Đang lưu</>}
          {state === 'saved' && <><Check className="size-3" aria-hidden /> Đã lưu</>}
        </span>
      </div>
      <ul className="space-y-2">
        {seats.map((s) => (
          <li key={s.id} className={cx('rounded-xl border border-line bg-surface p-3', !s.alive && 'opacity-60')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className={cx('font-semibold', !s.alive && 'line-through')}>{s.name}</span>
              <input
                aria-label={`Đoán vai của ${s.name}`}
                placeholder="Đoán vai…"
                className="min-h-10 w-36 rounded-lg border border-line bg-surface-2 px-2 text-sm"
                value={data.guess[s.id] ?? ''}
                onChange={(e) => save({ ...data, guess: { ...data.guess, [s.id]: e.target.value.slice(0, 30) } })}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TAGS.map((t) => {
                const on = data.tags[s.id] === t.v;
                return (
                  <button
                    key={t.v}
                    type="button"
                    aria-pressed={on}
                    onClick={() => save({ ...data, tags: { ...data.tags, [s.id]: on ? '' : t.v } })}
                    className={cx('min-h-9 cursor-pointer rounded-full border px-3 text-xs font-semibold', on ? t.cls : 'border-line text-muted')}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Ghi chú tự do</span>
        <textarea className={cx(inputCls, 'min-h-32 py-3')} value={data.text} onChange={(e) => save({ ...data, text: e.target.value.slice(0, 5000) })} />
      </label>
    </div>
  );
}
