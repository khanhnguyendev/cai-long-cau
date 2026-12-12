'use client';
/**
 * Admin → Đội & VĐV → "Chia đội tự động". The admin pastes the player list with levels, then
 * answers how the levels are ordered and how to split, previews the draw, and applies it (one
 * config_set). Team names and ids stay; only players (and group membership) change.
 */
import { useMemo, useState } from 'react';
import { Check, Dices, Shuffle } from 'lucide-react';
import { Alert, Button, Card, Field, Segmented, cx, inputCls, useConfirm, useToast } from '@/platform/ui/ui';
import {
  drawGroups,
  drawTeams,
  levelKind,
  parseRoster,
  slotGenders,
  splitsByGender,
  type DrawError,
  type DrawnTeam,
  type GroupMethod,
  type LevelOrder,
  type SlotMethod,
  type TeamMethod,
  type TourEvent,
  type TournamentState,
} from '../engine';
import { useErr, useT } from '../client/i18n';
import type { MessageKey } from '../i18n/messages';

type Send = (e: TourEvent) => Promise<{ ok: boolean; error?: string }>;

const ORDERS: LevelOrder[] = ['high_best', 'low_best', 'letter_a_best', 'list_order', 'none'];
const METHODS: TeamMethod[] = ['balanced', 'tiers', 'random'];

/** Radio cards: a question with a short explanation per answer. */
export function ChoiceCards<T extends string>({
  label,
  value,
  options,
  onChange,
  cols = 2,
}: {
  label: string;
  value: T | null;
  options: { value: T; title: string; desc?: string; disabled?: boolean; tag?: string }[];
  onChange: (v: T) => void;
  cols?: 1 | 2 | 3;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('grid gap-2', cols === 3 ? 'sm:grid-cols-3' : cols === 2 ? 'sm:grid-cols-2' : '')}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative flex min-h-14 cursor-pointer flex-col gap-0.5 rounded-xl border px-3.5 py-3 pr-10 text-left transition-[background-color,border-color,box-shadow,transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
              on ? 'border-primary bg-surface shadow-raised ring-1 ring-primary' : 'border-line bg-surface-2 hover:border-line-strong',
            )}
          >
            <span className="font-semibold leading-snug text-fg">
              {o.title}
              {o.tag && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 align-middle text-[11px] font-semibold text-primary">{o.tag}</span>}
            </span>
            {o.desc && <span className="text-xs text-muted">{o.desc}</span>}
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
  );
}

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="flex items-baseline gap-2 text-sm font-semibold text-fg">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs tabular-nums ring-1 ring-inset ring-line">{n}</span>
        {title}
      </legend>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {children}
    </fieldset>
  );
}

function Count({ got, need, label }: { got: number; need: number; label: string }) {
  return (
    <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums transition-colors duration-150', got === need ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-muted ring-1 ring-inset ring-line')}>
      {label}
    </span>
  );
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export function DrawTeams({ s, send }: { s: TournamentState; send: Send }) {
  const t = useT();
  const err = useErr();
  const toast = useToast();
  const ask = useConfirm();
  const { config } = s;
  const slots = config.slots;
  const nTeams = config.teams.length;
  const need = nTeams * slots.length;

  const [text, setText] = useState('');
  const [order, setOrder] = useState<LevelOrder | null>(null);
  const [method, setMethod] = useState<TeamMethod | null>(null);
  const [slotMethod, setSlotMethod] = useState<SlotMethod>('by_level');
  const [groupMethod, setGroupMethod] = useState<GroupMethod>('balanced');
  const [genderMode, setGenderMode] = useState<'split' | 'ignore'>('split');
  const [seed, setSeed] = useState<number | null>(null);

  const entries = useMemo(() => parseRoster(text), [text]);
  const kind = levelKind(entries);
  const nums = entries.map((e) => Number(e.level?.replace(',', '.'))).filter((x) => Number.isFinite(x));

  const slotG = useMemo(() => slotGenders(slots, config.tieFormats), [slots, config.tieFormats]);
  const gendered = splitsByGender(slotG);
  const bySex = gendered && genderMode === 'split';
  const menSlots = slots.filter((x) => slotG[x] === 'M');
  const womenSlots = slots.filter((x) => slotG[x] === 'F');
  const nMen = entries.filter((e) => e.gender === 'M').length;
  const nWomen = entries.filter((e) => e.gender === 'F').length;
  const groupStages = config.stages.filter((x) => x.type === 'groups');
  const seeded = config.stages.some((x) => x.type === 'knockout' && x.entrants.every((e) => 'team' in e));
  const fmt = config.tieFormats[config.stages[0].tieFormat];
  const matches = fmt?.matches.map((m) => ('slots' in m.lineup ? `${m.code} (${m.lineup.slots.join('+')})` : m.code)).join(', ') ?? '';

  // an answer that no longer fits the list is dropped
  const orderOk = (o: LevelOrder) => (o === 'high_best' || o === 'low_best' ? kind === 'number' : o === 'letter_a_best' ? kind === 'letter' : true);
  const chosenOrder = order && orderOk(order) ? order : null;
  const ready = entries.length > 0 && chosenOrder !== null && method !== null;

  const draw = useMemo(() => {
    if (!ready || seed === null) return null;
    const effective: TeamMethod = chosenOrder === 'none' ? 'random' : method!;
    const r = drawTeams({ entries, order: chosenOrder!, teams: nTeams, slots, method: effective, slotMethod, seed, slotGender: bySex ? slotG : undefined });
    if (!r.ok) return r;
    let teams: DrawnTeam[] = r.teams;
    // a knockout seeded by team order: strongest team first (seed 1)
    if (seeded && effective !== 'random') teams = [...teams].sort((a, b) => b.strength - a.strength);
    const groups = groupStages.map((g, gi) =>
      groupMethod === 'keep' ? null : drawGroups(teams.map((x) => x.strength), g.type === 'groups' ? g.groups.map((x) => x.teams.length) : [], effective === 'random' ? 'random' : (groupMethod as 'balanced' | 'random'), seed + gi + 1),
    );
    return { ok: true as const, teams, groups };
  }, [ready, seed, chosenOrder, method, entries, nTeams, slots, slotMethod, seeded, groupStages, groupMethod, bySex, slotG]);

  const errText = (e: DrawError) => t(`draw.err.${e.code}` as MessageKey, e as unknown as Record<string, string | number>);
  const numeric = chosenOrder === 'high_best' || chosenOrder === 'low_best';
  const strengthText = (v: number) => String(Math.round(Math.abs(v) * 10) / 10);

  const apply = async () => {
    if (!draw?.ok) return false;
    const yes = await ask({ title: t('draw.applyConfirm'), confirmLabel: t('draw.apply'), cancelLabel: t('common.cancel') });
    if (!yes) return false;
    const teams = config.teams.map((team, i) => ({ ...team, players: draw.teams[i].players }));
    let gi = 0;
    const stages = config.stages.map((st) => {
      if (st.type !== 'groups') return st;
      const g = draw.groups[gi++];
      if (!g) return st;
      return { ...st, groups: st.groups.map((x, k) => ({ ...x, teams: g[k].map((ti) => config.teams[ti].id) })) };
    });
    const r = await send({ type: 'config_set', config: { ...config, teams, stages } });
    if (r.ok) toast(t('draw.applied'), 'ok');
    else toast(err(r.error), 'error');
    return r.ok;
  };

  const detected =
    kind === 'number' && nums.length ? t('draw.detected.number', { min: Math.min(...nums), max: Math.max(...nums) }) : entries.length ? t(`draw.detected.${kind}` as MessageKey) : undefined;

  return (
    <Card title={t('draw.title')}>
      <div className="space-y-6">
        <p className="text-sm text-muted">{t('draw.intro')}</p>

        <Field id="bt-draw-list" label={t('draw.list')} hint={t('draw.listHint', { need, teams: nTeams, slots: slots.length }) + (gendered ? ' ' + t('draw.listHintSex') : '')}>
          <div>
            <textarea
              id="bt-draw-list"
              className={cx(inputCls, 'min-h-44 py-3 font-mono text-sm leading-relaxed')}
              value={text}
              spellCheck={false}
              placeholder={gendered ? 'Đạt, 5, nam\nLan, 4, nữ\nHùng, 4, nam\n…' : 'Đạt, 5\nMinh, 4\nHùng, 4\n…'}
              onChange={(e) => {
                setText(e.target.value.slice(0, 20_000));
                setSeed(null);
              }}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-live="polite">
            <Count got={entries.length} need={need} label={t('draw.count', { got: entries.length, need })} />
            {bySex && <Count got={nMen} need={nTeams * menSlots.length} label={t('draw.countMen', { got: nMen, need: nTeams * menSlots.length })} />}
            {bySex && <Count got={nWomen} need={nTeams * womenSlots.length} label={t('draw.countWomen', { got: nWomen, need: nTeams * womenSlots.length })} />}
          </div>
        </Field>

        <Question n={1} title={t('draw.q1')} hint={detected}>
          <ChoiceCards
            label={t('draw.q1')}
            value={chosenOrder}
            onChange={(v) => {
              setOrder(v);
              setSeed(null);
            }}
            options={ORDERS.map((o) => ({ value: o, title: t(`draw.order.${o}` as MessageKey), desc: t(`draw.order.${o}.desc` as MessageKey), disabled: !orderOk(o) }))}
          />
        </Question>

        <Question n={2} title={t('draw.q2')}>
          <ChoiceCards
            label={t('draw.q2')}
            value={chosenOrder === 'none' ? 'random' : method}
            cols={3}
            onChange={(v) => {
              setMethod(v);
              setSeed(null);
            }}
            options={METHODS.map((m) => ({
              value: m,
              title: t(`draw.method.${m}` as MessageKey),
              desc: t(`draw.method.${m}.desc` as MessageKey, { slots: slots.length }),
              disabled: chosenOrder === 'none' && m !== 'random',
              tag: m === 'balanced' ? t('draw.recommended') : undefined,
            }))}
          />
        </Question>

        {gendered && (
          <Question n={3} title={t('draw.qSex')} hint={t('draw.qSexHint', { men: menSlots.join(', '), women: womenSlots.join(', ') })}>
            <Segmented
              label={t('draw.qSex')}
              value={genderMode}
              onChange={setGenderMode}
              options={[
                { value: 'split', label: t('draw.sex.split') },
                { value: 'ignore', label: t('draw.sex.ignore') },
              ]}
            />
          </Question>
        )}

        {slots.length > 1 && (
          <Question n={gendered ? 4 : 3} title={t('draw.q3', { first: slots[0], last: slots[slots.length - 1] })} hint={t('draw.slotHint', { first: slots[0], matches })}>
            <Segmented
              label={t('draw.q3', { first: slots[0], last: slots[slots.length - 1] })}
              value={slotMethod}
              onChange={setSlotMethod}
              options={[
                { value: 'by_level', label: t('draw.slot.by_level', { first: slots[0] }) },
                { value: 'random', label: t('draw.slot.random') },
              ]}
            />
          </Question>
        )}

        {groupStages.length > 0 && (
          <Question n={3 + (gendered ? 1 : 0) + (slots.length > 1 ? 1 : 0)} title={t('draw.q4')} hint={t('draw.q4Hint')}>
            <Segmented
              label={t('draw.q4')}
              value={groupMethod}
              onChange={setGroupMethod}
              options={[
                { value: 'balanced', label: t('draw.group.balanced') },
                { value: 'random', label: t('draw.group.random') },
                { value: 'keep', label: t('draw.group.keep') },
              ]}
            />
          </Question>
        )}

        {seeded && <Alert kind="info">{t('draw.seedHint')}</Alert>}

        {!draw?.ok && (
          <div className="space-y-2">
            <Button className="w-full" size="lg" disabled={!ready} icon={<Dices className="size-5" aria-hidden />} onClick={() => setSeed(newSeed())}>
              {t('draw.go')}
            </Button>
            {!ready && <p className="text-center text-xs text-muted">{t('draw.answer')}</p>}
          </div>
        )}

        {draw && !draw.ok && <Alert kind="error">{errText(draw.error)}</Alert>}

        {draw?.ok && (
          <section aria-label={t('draw.preview')} className="space-y-4">
            <h3 className="font-title text-base">{t('draw.preview')}</h3>
            <div key={seed} className="settle grid gap-3 sm:grid-cols-2">
              {draw.teams.map((team, i) => (
                <div key={i} className="rounded-xl border border-line bg-surface-2 p-3">
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{config.teams[i].name}</span>
                    {numeric && <span className="text-xs tabular-nums text-muted">{t('draw.total', { n: strengthText(team.strength) })}</span>}
                  </div>
                  <ol className="space-y-1 text-sm">
                    {slots.map((slot) => (
                      <li key={slot} className="flex items-baseline gap-2">
                        <span className="w-6 shrink-0 font-semibold text-muted">{slot}</span>
                        <span className="min-w-0 flex-1 truncate">{team.players[slot]}</span>
                        {team.levels[slot] && chosenOrder !== 'list_order' && chosenOrder !== 'none' && <span className="text-xs tabular-nums text-muted">{team.levels[slot]}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            {draw.groups.map(
              (g, gi) =>
                g && (
                  <div key={gi} className="settle grid gap-3 sm:grid-cols-2">
                    {groupStages[gi].type === 'groups' &&
                      groupStages[gi].groups.map((grp, k) => (
                        <div key={grp.id} className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
                          <div className="mb-1 font-semibold">{grp.name}</div>
                          {g[k].map((ti) => config.teams[ti].name).join(' · ')}
                        </div>
                      ))}
                  </div>
                ),
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" icon={<Shuffle className="size-5" aria-hidden />} onClick={() => setSeed(newSeed())}>
                {t('draw.again')}
              </Button>
              <Button onClick={apply}>{t('draw.apply')}</Button>
            </div>
          </section>
        )}
      </div>
    </Card>
  );
}
