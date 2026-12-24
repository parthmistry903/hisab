import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { payBill } from '../data/acts.ts';
import { getMeta, setMeta } from '../data/db.ts';
import { newKey } from '../data/records.ts';
import { safe } from '../data/safe.ts';
import { book, patch, put, remove, settings } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Empty, Item, Round, Section, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import {
  addDays,
  type Bill,
  billGroups,
  type Day,
  type Due,
  dayName,
  hiddenSubs,
  isOver,
  type Keyed,
  longDay,
  money,
  nextDues,
  openDues,
  plain,
  type Repeat,
  shortDay,
  whole,
  yearly,
} from '../money/index.ts';
import { back, go } from '../router.tsx';
import { BillForm } from './bill-form.tsx';
import { BillSheet, dueWords } from './bill-sheet.tsx';
import { When } from './when.tsx';

/** Names he said are no subscription. Only on this phone, nobody else has to know. */
const never = signal<readonly string[] | null>(null);
const readNever = (): void =>
  void getMeta<string[]>('notSubs').then(
    (list) => {
      never.value = list ?? [];
    },
    () => {},
  );

/** One bill with a button that says it is paid. A tap on the rest opens the bill. */
const DueRow = ({ d }: { d: Due }) => {
  const income = d.bill.kind === 'in';
  return (
    <div class="due-row may-cut">
      <Item
        lead={<When d={d.day} />}
        title={d.bill.name}
        sub={d.day < day.value && !income ? dueWords(d) : income ? dayName(d.day, day.value) : `${whole(yearly(d.bill))} a year`}
        end={<Amount p={d.bill.paise} plus={income} />}
        onClick={() => go(`/bills/${d.bill.key}`)}
      />
      <button type="button" class="paid" aria-label={income ? `${d.bill.name} came` : `${d.bill.name} is paid`} onClick={() => payBill(d.bill, d.day)}>
        <Icon name="check" size={20} />
      </button>
    </div>
  );
};
const Group = ({ title, more, children }: { title: string; more?: ComponentChildren; children: ComponentChildren }) => (
  <>
    <div class="section">
      <h2 class="head">{title}</h2>
      {more}
    </div>
    <section class="card list">{children}</section>
  </>
);

const Found = ({ r }: { r: Repeat }) => {
  const add = (): void => {
    const key = newKey(now());
    void put('bill', key, {
      name: r.name,
      paise: r.paise,
      kind: 'sub',
      cat: r.cat ?? 'fun',
      acc: r.acc ?? settings.value.acc ?? 'bank',
      every: { n: 1, unit: 'month' },
      first: r.next < day.value ? day.value : r.next,
    });
    say(`${r.name} is in your bills`, () => void remove(['bill', key]));
  };
  return (
    <section class="card maybe-sub">
      <Item lead={<Disc icon="repeat" />} title={r.name} sub="Looks like a subscription" end={<Amount p={r.paise} />} />
      <div class="line">
        <Act short onClick={add}>
          Add it
        </Act>
        <Act
          short
          kind="soft"
          onClick={() => {
            never.value = [...(never.value ?? []), plain(r.name)];
            void setMeta('notSubs', never.value);
          }}
        >
          Never ask again
        </Act>
      </div>
    </section>
  );
};

export const Bills = () => {
  useEffect(readNever, []);
  const b = book.value;
  const g = billGroups(b, safe.value.period, day.value);
  // Nothing is offered before it is known what he does not want
  const no = never.value;
  const found = no ? hiddenSubs(b, day.value).filter((r) => !no.includes(plain(r.name))) : [];
  const sum = (l: Due[]): number => l.reduce((s, d) => s + d.bill.paise, 0);
  return (
    <main class="screen">
      <Top title="Bills" home="/plan">
        <Round icon="plus" label="New bill" onClick={() => go('/bills/new')} />
      </Top>
      {b.bills.length > 0 ? (
        <section class="card">
          <span class="label">All bills in a year</span>
          <div>
            <Amount p={Math.round(g.year / 100) * 100} size="num" />
          </div>
          <span class="label">That is {whole(g.year / 12)} a month.</span>
        </section>
      ) : (
        <Empty icon="repeat" title="No bills yet">
          <p class="body ink-2">Rent, Wi-Fi, subscriptions, an EMI. Hisab takes them off before it says what is safe to spend.</p>
          <Act short onClick={() => go('/bills/new')}>
            Add a bill
          </Act>
        </Empty>
      )}
      {found.slice(0, 2).map((r) => (
        <Found key={r.name} r={r} />
      ))}
      {g.come.length > 0 && (
        <Group title="Did it come?">
          {g.come.map((d) => (
            <DueRow key={d.bill.key + d.day} d={d} />
          ))}
        </Group>
      )}
      {g.late.length > 0 && (
        <Group title="Late" more={<span class="label">{money(sum(g.late))}</span>}>
          {g.late.map((d) => (
            <DueRow key={d.bill.key + d.day} d={d} />
          ))}
        </Group>
      )}
      {g.month.length > 0 && (
        <Group title="This month" more={<span class="label">{money(sum(g.month))}</span>}>
          {g.month.map((d) => (
            <DueRow key={d.bill.key + d.day} d={d} />
          ))}
        </Group>
      )}
      {g.later.length > 0 && (
        <Group title="Later">
          {g.later.map((d) => (
            <Item
              key={d.bill.key}
              lead={<When d={d.day} />}
              title={d.bill.name}
              sub={d.bill.kind === 'in' ? 'Comes in' : `${whole(yearly(d.bill))} a year`}
              end={<Amount p={d.bill.paise} plus={d.bill.kind === 'in'} />}
              onClick={() => go(`/bills/${d.bill.key}`)}
            />
          ))}
        </Group>
      )}
      {g.over.length > 0 && (
        <Group title="Ended">
          {g.over.map((x) => (
            <Item
              key={x.key}
              lead={<Disc icon="check" />}
              title={x.name}
              sub={x.until ? `Until ${shortDay(x.until, day.value)}` : 'Ended'}
              end={<Amount p={x.paise} />}
              onClick={() => go(`/bills/${x.key}`)}
            />
          ))}
        </Group>
      )}
    </main>
  );
};

const NewBill = () => {
  const [b, setB] = useState<Bill>({
    name: '',
    paise: 0,
    kind: 'bill',
    cat: 'bills',
    acc: settings.value.acc ?? 'bank',
    every: { n: 1, unit: 'month' },
    first: day.value,
    remind: 1,
  });
  return (
    <main class="screen with-act">
      <Top title="New bill" home="/bills" />
      <BillForm b={b} next={b.first} onChange={(part) => setB((old) => bare({ ...old, ...part }))} />
      <div class="act-foot">
        <Act
          disabled={!b.paise || !b.name}
          onClick={() => {
            const key = newKey(now());
            void put('bill', key, b);
            say(`${b.name} added`, () => void remove(['bill', key]));
            back('/bills');
          }}
        >
          {!b.paise ? 'Type the amount first' : !b.name ? 'Give it a name' : 'Add'}
        </Act>
      </div>
    </main>
  );
};
/** Without the fields that are `undefined`. */
const bare = (b: { [K in keyof Bill]?: Bill[K] | undefined }): Bill => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) as unknown as Bill;

interface Past {
  day: Day;
  /** The entry that paid it. Missing when it was skipped. */
  entry?: string;
  on?: Day;
  paise: number;
}
const OldBill = ({ b }: { b: Keyed<Bill> }) => {
  const [paying, setPaying] = useState<Due | null>(null);
  const [past, setPast] = useState<Past | null>(null);
  const today = day.value;
  const income = b.kind === 'in';
  const over = isOver(b, today);
  const dues = openDues({ ...book.value, bills: [b] }, today, addDays(today, 366 * 12), [b.kind]);
  const next = dues[0];
  const paid = book.value.entries.filter((e) => e.bill === b.key);
  const history: Past[] = [
    ...paid.map((e) => ({ day: e.due ?? e.day, entry: e.key, on: e.day, paise: e.paise })),
    ...(b.skipped ?? []).map((d) => ({ day: d, paise: 0 })),
  ].toSorted((x, y) => (x.day < y.day ? 1 : -1));
  // A new day or a new rhythm starts from the next time, so nothing old becomes late by it
  const change = (part: { [K in keyof Bill]?: Bill[K] | undefined }): void =>
    void patch('bill', b.key, { ...part, ...(part.every && next ? { first: next.day } : {}) } as Partial<Bill>);
  return (
    <main class="screen">
      <Top title={b.name} home="/bills">
        {over && <span class="tag">Ended</span>}
      </Top>
      <BillForm b={b} next={next?.day ?? nextDues(b, today, 1)[0] ?? b.until ?? b.first} onChange={change} />
      {next && !over && (
        <Act onClick={() => setPaying(next)}>{income ? `Did ${longDay(next.day)} come?` : next.day <= today ? 'Pay or skip' : `Pay or skip ${shortDay(next.day)}`}</Act>
      )}
      {history.length > 0 && (
        <>
          <Section title={income ? 'Came' : 'Paid'} {...(history.length > 1 && !income ? { more: `${money(paid.reduce((s, e) => s + e.paise, 0))} in all` } : {})} />
          <section class="card list">
            {history.slice(0, 24).map((h) => (
              <Item
                key={h.day}
                lead={<When d={h.day} />}
                title={h.entry ? (income ? 'Came' : 'Paid') : 'Skipped'}
                sub={!h.on ? 'Not paid this time' : h.on === h.day ? 'on the day' : `on ${shortDay(h.on, today)}`}
                end={h.entry ? <Amount p={h.paise} plus={income} /> : undefined}
                onClick={() => setPast(h)}
              />
            ))}
          </section>
        </>
      )}
      <div class="stack last-acts">
        {!over ? (
          <Act
            kind="soft"
            onClick={() => {
              void patch('bill', b.key, { ended: true });
              say(`${b.name} ended`, () => void patch('bill', b.key, { ended: undefined } as unknown as Partial<Bill>));
              back('/bills');
            }}
          >
            End it
          </Act>
        ) : (
          <Act
            kind="soft"
            onClick={() =>
              void patch('bill', b.key, {
                ended: undefined,
                until: undefined,
                first: nextDues({ ...b, until: undefined } as unknown as Bill, today, 1)[0] ?? today,
              } as unknown as Partial<Bill>)
            }
          >
            Start it again
          </Act>
        )}
        {!paid.length && (
          <Act
            kind="danger"
            onClick={() => {
              const { key, ...data } = b;
              void remove(['bill', key]);
              say(`${b.name} deleted`, () => void put('bill', key, data));
              back('/bills');
            }}
          >
            Delete
          </Act>
        )}
        <p class="label">{paid.length ? 'Ending keeps everything that was paid.' : 'Nothing was paid for it yet, so it can be deleted.'}</p>
      </div>
      {paying && <BillSheet due={paying} onClose={() => setPaying(null)} />}
      {past && (
        <Sheet title={`${past.entry ? (income ? 'Came' : 'Paid') : 'Skipped'}, ${shortDay(past.day, today)}`} onClose={() => setPast(null)}>
          <div class="sheet-acts">
            {past.entry && (
              <Act kind="soft" onClick={() => go(`/entries/${past.entry}`)}>
                Open the entry
              </Act>
            )}
            <Act
              kind="soft"
              onClick={() => {
                if (past.entry) {
                  const { key, ...data } = paid.find((e) => e.key === past.entry) ?? { key: '' };
                  if (key) {
                    void remove(['entry', key]);
                    say('Not paid any more', () => void put('entry', key, data as never));
                  }
                } else void patch('bill', b.key, { skipped: (b.skipped ?? []).filter((d) => d !== past.day) });
                setPast(null);
              }}
            >
              {past.entry ? (income ? 'It did not come' : 'It is not paid') : 'Do not skip it'}
            </Act>
          </div>
        </Sheet>
      )}
    </main>
  );
};
export const OneBill = ({ id }: { id: string }) => {
  if (id === 'new') return <NewBill />;
  const b = book.value.bills.find((x) => x.key === id);
  return b ? (
    <OldBill b={b} />
  ) : (
    <main class="screen">
      <Top title="" home="/bills" />
      <Empty icon="repeat" title="This bill is not here" />
    </main>
  );
};
