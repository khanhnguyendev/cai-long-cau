'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Alert, Button, Card, Field, Spinner, inputCls } from '@/platform/ui/ui';
import { PRESETS } from '../engine/presets';
import { BtError, api, bt } from '../client/api';
import { useErr, useT } from '../client/i18n';
import { Header } from './shared';

interface Item {
  id: string;
  slug: string;
  title: string;
  status: 'setup' | 'live' | 'finished';
  created_at: string;
}

export default function Home() {
  const t = useT();
  const [data, setData] = useState<{ tournaments: Item[]; admin: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    bt<{ tournaments: Item[]; admin: boolean }>(api.tournaments).then(setData, (e: Error) => setError(e.message));
  }, []);

  return (
    <main className="safe-pad mx-auto max-w-2xl px-4 py-6">
      <Header />
      <div className="space space-badminton mb-6 p-5">
        <h1 className="font-title text-2xl font-bold">{t('home.title')}</h1>
        <p className="mt-1 text-sm">{t('app.tagline')}</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!data && !error && <Spinner inline label={t("common.loading")} />}
      {data && (
        <>
          {data.tournaments.length === 0 ? (
            <p className="text-muted">{t('home.empty')}</p>
          ) : (
            <ul className="space-y-2">
              {data.tournaments.map((x) => (
                <li key={x.id}>
                  <Link href={`/badminton-tour/t/${x.slug}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 hover:bg-surface-2">
                    <span>
                      <span className="block font-semibold">{x.title}</span>
                      <span className="text-sm text-muted">{t(`status.${x.status}`)}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-8">{data.admin ? <CreateForm /> : <p className="text-sm text-muted">{t('home.adminOnly')}</p>}</div>
        </>
      )}
    </main>
  );
}

function CreateForm() {
  const t = useT();
  const err = useErr();
  const router = useRouter();
  const [preset, setPreset] = useState(PRESETS[0].id);
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const p = PRESETS.find((x) => x.id === preset)!;

  const create = async () => {
    setError(null);
    try {
      const r = await bt<{ slug: string }>(api.tournaments, { method: 'POST', body: { slug, preset } });
      router.push(`/badminton-tour/t/${r.slug}/admin`);
      return true;
    } catch (e) {
      setError(e instanceof BtError && e.issues ? e.issues.map((i) => `${i.path}: ${i.message}`).join('\n') : err(e));
      return false;
    }
  };

  return (
    <Card title={t('home.create')}>
      <div className="space-y-4">
        <Field id="bt-preset" label={t('home.preset')}>
          <select id="bt-preset" className={inputCls} value={preset} onChange={(e) => setPreset(e.target.value)}>
            {PRESETS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-sm text-muted">{p.description}</p>
        <Field id="bt-slug" label={t('home.slug')} hint={t('home.slugHint')}>
          <input id="bt-slug" className={inputCls} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="cai-long-cau-2027" />
        </Field>
        {error && <Alert kind="error"><span className="whitespace-pre-line">{error}</span></Alert>}
        <Button onClick={create} disabled={!slug}>
          {t('home.createBtn')}
        </Button>
      </div>
    </Card>
  );
}
