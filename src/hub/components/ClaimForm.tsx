'use client';
import { useMemo, useState } from 'react';
import { Check, Search, UserPlus } from 'lucide-react';
import { Button, cx, inputCls, useToast } from '@/platform/ui/ui';
import { claimMember, withdrawClaim } from '../server/memberActions';
import { Avatar } from './Avatar';

/** Pick yourself in the member list, or ask for a new name. */
export function ClaimForm({ people }: { people: { id: string; name: string }[] }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => {
    const k = q.trim().toLocaleLowerCase('vi');
    return k ? people.filter((p) => p.name.toLocaleLowerCase('vi').includes(k)) : people;
  }, [people, q]);
  const ready = fresh ? name.trim().length > 0 : !!pick;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return;
        setBusy(true);
        const r = await claimMember(fresh ? { newName: name } : { personId: pick! });
        setBusy(false);
        if (!r.ok) toast(r.error, 'error');
        else toast(r.status === 'approved' ? 'Đã gắn tài khoản' : 'Đã gửi, chờ admin duyệt', 'ok');
      }}
    >
      {!fresh && (
        <>
          {people.length > 8 && (
            <label className="relative block">
              <span className="sr-only">Tìm tên</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
              <input className={cx(inputCls, 'pl-10')} placeholder="Tìm tên của bạn" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          )}
          <div role="radiogroup" aria-label="Thành viên" className="grid max-h-[22rem] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {shown.map((p) => {
              const on = pick === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPick(p.id)}
                  className={cx(
                    'flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border px-2.5 text-left transition-colors duration-150',
                    on ? 'border-fg bg-fg text-bg' : 'border-line bg-surface hover:border-line-strong',
                  )}
                >
                  <Avatar name={p.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                  {on && <Check className="size-4 shrink-0" aria-hidden />}
                </button>
              );
            })}
            {shown.length === 0 && <p className="col-span-full py-4 text-center text-sm text-muted">Không thấy tên nào khớp.</p>}
          </div>
        </>
      )}
      {fresh && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Tên của bạn trong nhóm</span>
          <input autoFocus className={inputCls} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Minh Béo" />
        </label>
      )}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" size="lg" loading={busy} disabled={!ready} className="sm:flex-1">
          Đây là tôi
        </Button>
        <Button
          variant="ghost"
          size="lg"
          icon={fresh ? undefined : <UserPlus className="size-5" aria-hidden />}
          onClick={() => {
            setFresh(!fresh);
            setPick(null);
          }}
        >
          {fresh ? 'Chọn trong danh sách' : 'Tôi chưa có trong danh sách'}
        </Button>
      </div>
    </form>
  );
}

export function WithdrawButton() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await withdrawClaim();
        setBusy(false);
        if (!r.ok) toast(r.error, 'error');
      }}
    >
      Chọn lại
    </Button>
  );
}
