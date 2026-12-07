'use client';
import { useState } from 'react';
import { CalendarPlus, Check } from 'lucide-react';
import { Button, useConfirm, useToast } from '@/platform/ui/ui';
import { enroll, unenroll } from '../server/memberActions';

export function EnrollButton({ eventId, enrolled }: { eventId: string; enrolled: boolean }) {
  const toast = useToast();
  const ask = useConfirm();
  const [busy, setBusy] = useState(false);
  const go = async (fn: () => ReturnType<typeof enroll>, ok: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    toast(r.ok ? ok : r.error, r.ok ? 'ok' : 'error');
  };
  if (enrolled) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="tv-pop inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ok/15 px-4 font-semibold text-ok-strong">
          <Check className="size-5" aria-hidden />
          Bạn đã đăng ký
        </span>
        <Button
          variant="ghost"
          loading={busy}
          onClick={async () => {
            if (await ask({ title: 'Hủy đăng ký?', confirmLabel: 'Hủy đăng ký', cancelLabel: 'Giữ lại', danger: true })) void go(() => unenroll(eventId), 'Đã hủy đăng ký');
          }}
        >
          Hủy
        </Button>
      </div>
    );
  }
  return (
    <Button size="lg" loading={busy} className="w-full" icon={<CalendarPlus className="size-5" aria-hidden />} onClick={() => go(() => enroll(eventId), 'Đã đăng ký, hẹn gặp bạn!')}>
      Đăng ký tham gia
    </Button>
  );
}
