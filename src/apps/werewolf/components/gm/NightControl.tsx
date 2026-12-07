'use client';
import { useState } from 'react';
import { Bot, Check, ChevronRight, Circle, SkipForward } from 'lucide-react';
import type { GMView } from '@/apps/werewolf/engine/projections';
import { STEP_LABEL, STEP_SCRIPT } from '@/apps/werewolf/engine/night';
import { Alert, Button, Card, Countdown, cx } from '@/platform/ui/ui';
import type { GmAct } from './GMApp';
import { StepForm } from './StepForm';

export function NightControl({ g, act, isDemo }: { g: GMView; act: GmAct; isDemo: boolean }) {
  const s = g.state;
  const night = s.night!;
  const step = night.steps[night.idx];
  const auto = s.settings.nightMode === 'auto';
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<{ data: Record<string, unknown>; list: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [override, setOverride] = useState(false);

  const submit = async (data: Record<string, unknown>, ack = false) => {
    setBusy(true);
    setErr(null);
    const r = await act({ type: 'night_submit', step: step.key, data, ack }, { silent: true });
    setBusy(false);
    if (r.warnings?.length) setWarnings({ data, list: r.warnings });
    else if (r.error) setErr(r.error);
    else {
      setWarnings(null);
      setOverride(false);
    }
  };

  if (!step) return <Card title={`Đêm ${night.n}`}>Đang tính kết quả…</Card>;
  const script = STEP_SCRIPT[step.key];
  const big = s.settings.scriptLargeText;

  return (
    <div className="space-y-4">
      {/* progress */}
      <ol className="flex flex-wrap gap-1.5" aria-label="Các bước trong đêm">
        {night.steps.map((st, i) => (
          <li
            key={st.key}
            className={cx(
              'flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold',
              i === night.idx ? 'border-moon bg-moon/15 text-moon' : i < night.idx ? 'border-line text-muted line-through' : 'border-line text-muted',
            )}
          >
            {i < night.idx ? <Check className="size-3" aria-hidden /> : <Circle className="size-3" aria-hidden />}
            {STEP_LABEL[st.key]}
          </li>
        ))}
      </ol>

      <Card
        title={
          <span className="flex items-center gap-2">
            Đêm {night.n} · {STEP_LABEL[step.key]}
            {!step.actors.length && step.key !== 'identify' && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-muted">mồi giả</span>}
          </span>
        }
        action={auto ? <Countdown deadline={step.endAt ?? step.deadline} paused={null} size="sm" /> : null}
      >
        <div className={cx('mb-4 rounded-xl bg-surface-2 p-3', big ? 'text-xl leading-relaxed' : 'text-sm')}>
          <p className="font-semibold text-moon">Đọc to:</p>
          <p>{script.wake}</p>
          <p className="mt-2 text-muted">Sau đó: {script.sleep}</p>
        </div>

        {auto ? (
          <div className="space-y-3">
            <p className="text-sm">
              {step.done ? (
                <span className="text-ok">Đã xong — chờ hết thời gian ngẫu nhiên để giữ bí mật.</span>
              ) : step.actors.length ? (
                'Đang chờ người chơi hành động trên điện thoại…'
              ) : (
                'Bước mồi giả (vai đã chết / không có) — sẽ tự kết thúc.'
              )}
            </p>
            {step.key === 'wolves' && (
              <ul className="text-sm text-muted">
                {step.actors.map((w) => {
                  const t = night.actions.wolfVotes?.[w];
                  return (
                    <li key={w}>
                      {s.seats.find((p) => p.id === w)?.name}: {t === undefined ? 'đang chọn…' : t === null ? 'không cắn' : s.seats.find((p) => p.id === t)?.name}
                    </li>
                  );
                })}
                {night.actions.littleGirl?.peeked && <li className="text-warn">Cô Bé đã hé mắt{night.actions.littleGirl.caught ? ' và bị phát hiện' : ''}.</li>}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setOverride((x) => !x)} disabled={!step.actors.length && step.key !== 'witch'}>
                {override ? 'Đóng' : 'Làm thay'}
              </Button>
              <Button variant="secondary" icon={<SkipForward className="size-5" aria-hidden />} onClick={() => act({ type: 'night_skip' })}>
                Kết thúc bước
              </Button>
            </div>
            {isDemo && (
              <Button variant="ghost" className="w-full" icon={<Bot className="size-5" aria-hidden />} onClick={() => act({ type: 'demo_bots' })}>
                Bot tự hành động
              </Button>
            )}
            {override && <StepForm key={`${night.n}-${step.key}-o`} s={s} step={step} witchVictims={g.witchVictims} onSubmit={(d) => submit(d)} busy={busy} submitLabel="Ghi nhận thay người chơi" />}
          </div>
        ) : (
          <div className="space-y-3">
            <StepForm key={`${night.n}-${step.key}`} s={s} step={step} witchVictims={g.witchVictims} onSubmit={(d) => submit(d)} busy={busy} />
            <Button variant="ghost" className="w-full" icon={<ChevronRight className="size-5" aria-hidden />} onClick={() => act({ type: 'night_skip' })}>
              Bỏ qua bước này
            </Button>
          </div>
        )}

        {err && <div className="mt-3"><Alert kind="error">{err}</Alert></div>}
        {warnings && (
          <div className="mt-3 space-y-2">
            <Alert kind="warn">
              <ul className="list-disc pl-4">
                {warnings.list.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Alert>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setWarnings(null)}>Sửa lại</Button>
              <Button onClick={() => submit(warnings.data, true)} loading={busy}>Vẫn tiếp tục</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
