import { computed, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { safe } from '../data/safe.ts';
import { book, settings } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Icon } from '../kit/icon.tsx';
import { Disc, Item, Pill, Section, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import {
  addDays,
  balances,
  type Due,
  debts,
  goalSums,
  limits,
  type MonthParts,
  money,
  monthParts,
  openDues,
  type Period,
  periodName,
  shiftPeriod,
  short,
  whole,
  yearly,
} from '../money/index.ts';
import { go } from '../router.tsx';
import { dueWords } from './bill-sheet.tsx';
import { GoalCard } from './goal-card.tsx';
import { LimitRow } from './limit-row.tsx';
import { When } from './when.tsx';

const ago = signal(0);
const now = computed(() => safe.value.period);
const shown = computed(() => shiftPeriod(now.value, -ago.value, settings.value.payday));
const parts = computed(() => monthParts(book.value, shown.value, ago.value ? shown.value.to : day.value));

const Whole = ({ m }: { m: MonthParts }) => {
  const title = { came: 'Came in this month', coming: 'Comes in this month', had: 'You had at the start' }[m.from];
  const over = m.rest < 0;
  const share: [string, number, string][] = [
    ['Bills', m.bills, 'whole-1'],
    ['Set aside', m.aside, 'whole-2'],
    ['To live on', m.live, 'whole-3'],
    ...(over ? [] : ([['Not planned', m.rest, 'whole-4']] as [string, number, string][])),
  ];
  const all = share.reduce((s, [, p]) => s + Math.max(0, p), 0) || 1;
  return (
    <section class="card chart-card" aria-label="This month">
      <div class="between">
        <div>
          <span class="label">{ago.value ? periodName(shown.value) : title}</span>
          <div>
            <Amount p={m.whole} size="num" />
          </div>
        </div>
        {ago.value === 0 && (
          <Pill inCard onClick={() => go('/payday')}>
            Change
          </Pill>
        )}
      </div>
      <div class="whole" role="img" aria-label={share.map(([n, p]) => `${n} ${money(p)}`).join(', ')}>
        {share
          .filter(([, p]) => p > 0)
          .map(([n, p, c]) => (
            <i key={n} class={c} style={{ flexGrow: p / all, flexBasis: 0 }}>
              {p / all > 0.13 ? `${Math.round((p / all) * 100)}%` : ''}
            </i>
          ))}
      </div>
      {over && <p class="more-than careful">{`${whole(-m.rest)} more than ${m.from === 'had' ? 'you had' : m.from === 'coming' ? 'comes in' : 'came in'}`}</p>}
      <div class="parts">
        {share.map(([n, p, c]) => (
          <div key={n}>
            <i class={`swatch ${c}`} />
            <span class="label">{n}</span>
            <Amount p={p} />
          </div>
        ))}
      </div>
    </section>
  );
};

/** A part of the plan that is still empty: what it is good for, and the one thing to do. */
const Explain = ({ icon, act, to, children }: { icon: string; act: string; to: string; children: ComponentChildren }) => (
  <section class="card explain">
    <Disc icon={icon} />
    <p class="body ink-2 grow">{children}</p>
    <Pill inCard onClick={() => go(to)}>
      {act}
    </Pill>
  </section>
);

const Bills = () => {
  const b = book.value;
  const live = b.bills.filter((x) => x.kind !== 'in' && !x.ended && !(x.until && x.until < day.value));
  // The next time of each bill, so a weekly one does not fill the list
  const next = new Map<string, Due>();
  for (const d of openDues(b, day.value, addDays(day.value, 366))) if (!next.has(d.bill.key)) next.set(d.bill.key, d);
  if (!live.length)
    return (
      <>
        <Section title="Bills" />
        <Explain icon="repeat" act="Add a bill" to="/bills/new">
          Rent, Wi-Fi, subscriptions. They are taken off before the daily number, so none surprises you.
        </Explain>
      </>
    );
  return (
    <>
      <Section title="Bills" more="Add" to="/bills/new" />
      <section class="card list">
        {[...next.values()].slice(0, 4).map((d) => (
          <Item
            key={d.bill.key}
            lead={<When d={d.day} />}
            title={d.bill.name}
            sub={
              <>
                {dueWords(d)} · {short(yearly(d.bill))} a year
              </>
            }
            end={<Amount p={d.bill.paise} />}
            onClick={() => go(`/bills/${d.bill.key}`)}
          />
        ))}
      </section>
      <button type="button" class="label all" onClick={() => go('/bills')}>
        {live.length === 1 ? 'One bill' : `All ${live.length} together`}: {short(live.reduce((s, x) => s + yearly(x), 0))} a year
        <Icon name="next" size={16} />
      </button>
    </>
  );
};

const Goals = () => {
  const b = book.value;
  const sums = goalSums(b);
  const list = b.goals.filter((g) => !g.done);
  return (
    <>
      <Section title="Goals" {...(list.length ? { more: 'Add', to: '/goals/new' } : {})} />
      {list.length ? (
        <div class="stack">
          {list.map((g) => (
            <GoalCard key={g.key} g={g} has={sums.get(g.key) ?? 0} />
          ))}
        </div>
      ) : (
        <Explain icon="flag" act="Add a goal" to="/goals/new">
          Something you save for. The money stays in the bank, only the daily number stops counting it.
        </Explain>
      )}
    </>
  );
};

/** One line for the friends and one for the accounts, both open their own page. */
const Others = () => {
  const b = book.value;
  const owed = [...debts(b).values()];
  const [plus, minus] = [owed.filter((p) => p > 0), owed.filter((p) => p < 0)].map((l) => (l ?? []).reduce((s, p) => s + p, 0)) as [number, number];
  const all = [...balances(b)].map(([k, p]) => [b.accs.get(k)?.type === 'save', p] as const);
  const [away, spend] = [true, false].map((w) => all.filter(([a]) => a === w).reduce((s, [, p]) => s + p, 0)) as [number, number];
  return (
    <>
      <Section title="Friends and accounts" />
      <section class="card list">
        <Item
          lead={<Disc icon="people" hue="blue" />}
          title="Friends"
          sub={plus ? (minus ? `You owe ${money(-minus)}` : 'comes back to you') : minus ? 'you owe' : 'Nobody owes anything'}
          end={(plus || minus) !== 0 && <Amount p={plus || -minus} />}
          onClick={() => go('/friends')}
        />
        <Item
          lead={<Disc icon="bank" hue="green" />}
          title="Accounts"
          sub={away ? `and ${short(away)} put away` : 'to spend'}
          end={<Amount p={Math.trunc(spend / 100) * 100} />}
          onClick={() => go('/accounts')}
        />
      </section>
    </>
  );
};

/** The months he can look back to, newest first. */
const Months = ({ onClose }: { onClose: () => void }) => {
  const list: Period[] = [];
  const first = book.value.entries.at(-1)?.day ?? day.value;
  for (let p = now.value; p.to >= first && list.length < 24; p = shiftPeriod(p, -1, settings.value.payday)) list.push(p);
  return (
    <Sheet title="Which month?" onClose={onClose}>
      {list.map((p, i) => (
        <button
          type="button"
          class="field"
          key={p.from}
          onClick={() => {
            ago.value = i;
            onClose();
          }}
        >
          <span class="row grow">{i > 11 ? `${periodName(p)} ${p.from.slice(0, 4)}` : periodName(p)}</span>
          {i === ago.value && <Icon name="check" size={20} label="Shown" />}
        </button>
      ))}
    </Sheet>
  );
};

export const Plan = () => {
  const [choose, setChoose] = useState(false);
  const list = limits(book.value, shown.value);
  return (
    <main class="screen with-tabs">
      <Top title="Plan">
        <Pill end="down" onClick={() => setChoose(true)}>
          {periodName(shown.value)}
        </Pill>
      </Top>
      <Whole m={parts.value} />
      {list.length ? (
        <>
          <Section title="Limits" more="Edit" to="/limits" />
          <section class="card limits-list">
            {list.map((l) => (
              <LimitRow key={l.cat} l={l} p={shown.value} onClick={() => go('/limits')} />
            ))}
          </section>
        </>
      ) : (
        <>
          <Section title="Limits" />
          <Explain icon="scale" act="Set a limit" to="/limits">
            For what grows too easily, like food or shopping. You see how much is left.
          </Explain>
        </>
      )}
      <Bills />
      <Goals />
      <Others />
      {choose && <Months onClose={() => setChoose(false)} />}
    </main>
  );
};
