'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, ViewTransition } from 'react';
import { Check, ChevronRight, Sparkles, Trophy } from 'lucide-react';
import { Alert, Button, Card, Field, Spinner, cx, inputCls } from '@/platform/ui/ui';
import { PRESETS, presetConfig } from '../engine/presets';
import { BtError, api, bt } from '../client/api';
import { useErr, useT } from '../client/i18n';
import { Header } from './shared';
import { AdminSignIn } from './AdminSignIn';

interface Item {
  id: string;
  slug: string;
  title: string;
  status: 'setup' | 'live' | 'finished';
  created_at: string;
}

export default function Home() {
  const t = useT();
  const [data, setData] = useState<{ tournaments: Item[]; admin: boolean; email: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => bt<{ tournaments: Item[]; admin: boolean; email: string | null }>(api.tournaments).then(setData, (e: Error) => setError(e.message)), []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-2xl flex-col gap-5 px-4 pt-3 pb-8">
      <Header />
      {/* Same shape and name as the hub's space, so opening the app morphs the card into this header. */}
      <ViewTransition name="space-badminton-tour" share="morph" default="none">
        <header className="space space-badminton flex min-h-48 flex-col justify-between gap-6 rounded-[20px] p-5 sm:p-6">
          <Trophy className="size-5 opacity-70" aria-hidden />
          <span>
            <h1 className="font-display text-[2.5rem] leading-none sm:text-[3.25rem]">{t('home.title')}</h1>
            <p className="mt-2 max-w-[34ch] text-sm opacity-75">{t('app.tagline')}</p>
          </span>
        </header>
      </ViewTransition>
      {error && <Alert kind="error">{error}</Alert>}
      {!data && !error && <Spinner inline label={t('common.loading')} />}
      {data && (
        <div className="tab-in flex flex-col gap-5">
          {data.tournaments.length === 0 ? (
            <p className="rounded-2xl bg-surface-2/60 p-6 text-center text-sm text-muted">{t('home.empty')}</p>
          ) : (
            <ul className="settle space-y-2" aria-label={t('home.list')}>
              {data.tournaments.map((x) => (
                <li key={x.id}>
                  <Link href={`/badminton-tour/t/${x.slug}`} className="lift group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-raised hover:bg-surface-2">
                    <span className="min-w-0">
                      <span className="block truncate font-title">{x.title}</span>
                      <span className="text-sm text-muted">{t(`status.${x.status}`)}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 ease-out group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.admin ? <CreateForm /> : <AdminSignIn why={t('home.adminOnly')} email={data.email} onSignedOut={load} />}
        </div>
      )}
    </main>
  );
}

/** "Cái Lồng Câu 2027" → "cai-long-cau-2027" (Vietnamese marks dropped, đ → d). */
function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

function CreateForm() {
  const t = useT();
  const err = useErr();
  const router = useRouter();
  const [preset, setPreset] = useState(PRESETS[0].id);
  const [name, setName] = useState(PRESETS[0].config.meta.name);
  const [nameEdited, setNameEdited] = useState(false);
  const [date, setDate] = useState(today);
  const [venue, setVenue] = useState(PRESETS[0].config.meta.venue ?? '');
  const [slugInput, setSlugInput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slug = slugInput ?? slugify(name);

  const choose = (id: string) => {
    const p = PRESETS.find((x) => x.id === id)!;
    setPreset(id);
    // A name the admin typed is kept; otherwise follow the preset.
    if (!nameEdited) setName(p.config.meta.name);
    if (!venue) setVenue(p.config.meta.venue ?? '');
  };

  const create = async () => {
    setError(null);
    const config = presetConfig(preset)!;
    config.meta = { ...config.meta, name: name.trim(), date, venue: venue.trim() };
    try {
      const r = await bt<{ slug: string }>(api.tournaments, { method: 'POST', body: { slug, config } });
      router.push(`/badminton-tour/t/${r.slug}/admin`);
      return true;
    } catch (e) {
      setError(e instanceof BtError && e.issues ? e.issues.map((i) => `${i.path}: ${i.message}`).join('\n') : err(e));
      return false;
    }
  };

  return (
    <Card title={t('home.create')}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 block text-sm font-semibold text-fg">{t('home.preset')}</legend>
          <div role="radiogroup" aria-label={t('home.preset')} className="settle grid gap-2 sm:grid-cols-2">
            {PRESETS.map((p) => {
              const on = p.id === preset;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(p.id)}
                  className={cx(
                    'relative flex min-h-14 cursor-pointer flex-col gap-0.5 rounded-xl border px-3.5 py-3 pr-10 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98]',
                    on ? 'border-primary bg-surface shadow-raised ring-1 ring-primary' : 'border-line bg-surface-2 hover:border-line-strong',
                  )}
                >
                  <span className="font-semibold leading-snug text-fg">{p.name}</span>
                  <span className="line-clamp-2 text-xs text-muted">{p.description}</span>
                  <span
                    aria-hidden
                    className={cx(
                      'absolute right-3 top-3 grid size-5 place-items-center rounded-full transition-[background-color,transform,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
                      on ? 'scale-100 bg-primary text-on-primary opacity-100' : 'scale-75 opacity-0',
                    )}
                  >
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field id="bt-name" label={t('home.name')}>
          <input
            id="bt-name"
            className={inputCls}
            value={name}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setNameEdited(true);
            }}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="bt-date" label={t('home.date')}>
            <input id="bt-date" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field id="bt-venue" label={t('home.venue')}>
            <input id="bt-venue" className={inputCls} value={venue} maxLength={120} onChange={(e) => setVenue(e.target.value)} />
          </Field>
        </div>
        <Field id="bt-slug" label={t('home.slug')} hint={t('home.slugHint', { url: `/badminton-tour/t/${slug || '…'}` })}>
          <input
            id="bt-slug"
            className={inputCls}
            value={slug}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="cai-long-cau-2027"
          />
        </Field>

        {error && (
          <Alert kind="error">
            <span className="whitespace-pre-line">{error}</span>
          </Alert>
        )}
        <div className="space-y-2">
          <Button type="submit" size="lg" className="w-full" icon={<Sparkles className="size-5" aria-hidden />} disabled={!slug || !name.trim() || !date} onClick={create}>
            {t('home.createBtn')}
          </Button>
          <p className="text-center text-xs text-muted">{t('home.after')}</p>
        </div>
      </form>
    </Card>
  );
}
