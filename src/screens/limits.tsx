import { useState } from 'preact/hooks';
import { changeCat } from '../data/acts.ts';
import { safe } from '../data/safe.ts';
import { book } from '../data/store.ts';
import { Amount } from '../kit/amount.tsx';
import { Act, Disc, Item, Meter, Top } from '../kit/kit.tsx';
import { say } from '../kit/toast.tsx';
import { type Cat, type Keyed, money, spentOn, usualFor, whole } from '../money/index.ts';
import { AmountSheet } from './amount-sheet.tsx';

/** The most he wants to spend on each category in one of his months. */
export const Limits = () => {
  const [open, setOpen] = useState<Keyed<Cat> | null>(null);
  const b = book.value;
  const { period } = safe.value;
  const cats = [...b.cats.values()].filter((c) => c.for === 'out' && !c.hidden);
  const sum = cats.reduce((s, c) => s + (c.limit ?? 0), 0);
  const live = b.plans.get(period.from)?.live ?? b.settings.limit;
  const usual = (c: Keyed<Cat>): number | null => usualFor(b, c.key, period, b.settings.payday);
  const hint = open ? usual(open) : null;
  return (
    <main class="screen">
      <Top title="Limits" home="/plan" />
      <section class="card chart-card">
        <div>
          <span class="label">All limits together</span>
          <div>
            <Amount p={sum} size="num" />
          </div>
        </div>
        {live !== undefined && live > 0 && sum > 0 && <Meter used={sum / live} state={sum > live ? 'over' : 'fine'} label={`${money(sum)} of ${money(live)}`} />}
        <p class="label">
          {!sum
            ? 'Set one where you want to be careful. You do not need all of them.'
            : live === undefined
              ? 'You have not said how much you want to live on.'
              : sum > live
                ? `${whole(sum - live)} more than the ${whole(live)} you live on.`
                : `Of ${whole(live)} to live on. ${whole(live - sum)} has no limit.`}
        </p>
      </section>
      <section class="card list below">
        {cats.map((c) => {
          const u = usual(c);
          const now = spentOn(b, c.key, period);
          return (
            <Item
              key={c.key}
              lead={<Disc icon={c.icon} hue={c.hue} />}
              title={c.name}
              sub={u ? `Usually ${money(u)}` : now > 0 ? `${whole(now)} this month` : 'Nothing yet'}
              end={c.limit ? <Amount p={c.limit} /> : <span class="label">Set</span>}
              onClick={() => setOpen(c)}
            />
          );
        })}
      </section>
      {open && (
        <AmountSheet
          title={`Limit for ${open.name}`}
          start={open.limit}
          line={(p) => (p ? `${whole(p / period.days)} a day` : 'For one month')}
          hint={hint ? ['Usually', hint] : undefined}
          onDone={(p) => {
            changeCat(open.key, { limit: p });
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        >
          {open.limit !== undefined && (
            <Act
              kind="soft"
              onClick={() => {
                const { key, limit } = open;
                changeCat(key, { limit: undefined });
                say(`No limit for ${open.name}`, () => changeCat(key, { limit }));
                setOpen(null);
              }}
            >
              Remove the limit
            </Act>
          )}
        </AmountSheet>
      )}
    </main>
  );
};
