'use client';
import { useState } from 'react';
import { MapPinCheck } from 'lucide-react';
import { Alert, Button } from '@/platform/ui/ui';
import { checkIn } from '../server/memberActions';

export function CheckinButton({ eventId, token }: { eventId: string; token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {error && <Alert kind="error">{error}</Alert>}
      <Button
        size="xl"
        loading={busy}
        className="w-full"
        icon={<MapPinCheck className="size-6" aria-hidden />}
        onClick={async () => {
          setBusy(true);
          const r = await checkIn(eventId, token);
          setBusy(false);
          setError(r.ok ? null : r.error);
        }}
      >
        Check-in
      </Button>
    </div>
  );
}
