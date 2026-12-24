import '../styles/accounts.css';
import { useRef, useState } from 'preact/hooks';
import { newKey } from '../data/records.ts';
import { book, patch, put } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { EntryRow } from '../kit/entry-row.tsx';
import { Act, Disc, Empty, Field, Item, Round, Section, Switch, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import { type Acc, balances, dayAt, find, type Keyed, lastCheck, money, nearDay, type Paise, shownAs } from '../money/index.ts';
import { back, go } from '../router.tsx';
import { showEntries } from '../ui.ts';
import { AmountSheet } from './amount-sheet.tsx';
import { CheckSheet } from './check-sheet.tsx';
import { Chosen, Line } from './pick.tsx';

const KINDS: readonly (readonly [Acc['type'], string, string])[] = [
  ['bank', 'Bank account', 'With UPI and debit card'],
  ['cash', 'Cash', 'What is in your pocket'],
  ['wallet', 'Wallet', 'UPI Lite, Paytm, metro card'],
  ['card', 'Credit card', 'What you pay with it is to pay later'],
  ['save', 'Put away', 'Fixed deposit, savings'],
];
const kindName = (t: Acc['type']): string => KINDS.find(([k]) => k === t)?.[1] ?? '';
const KindSheet = ({ value, onPick, onClose }: { value: Acc['type']; onPick: (t: Acc['type']) => void; onClose: () => void }) => (
  <Sheet title="What kind is it?" onClose={onClose}>
    {KINDS.map(([k, name, what]) => (
      <Item key={k} lead={<Disc icon={k} />} title={name} sub={what} end={<Chosen on={k === value} />} onClick={() => onPick(k)} />
    ))}
  </Sheet>
);
/** A card says what is to pay, everything else what is in it. */
const Balance = ({ a, p }: { a: Acc; p: Paise }) =>
  a.type === 'card' && p <= 0 ? (
    <span class="line">
      <Amount p={-p} /> <span class="label">to pay</span>
    </span>
  ) : (
    <Amount p={p} />
  );

export const Accounts = () => {
  const b = book.value;
  const sums = balances(b);
  const all = [...b.accs.values()];
  const group = (away: boolean): Keyed<Acc>[] => all.filter((a) => !a.hidden && (a.type === 'save') === away);
  const hidden = all.filter((a) => a.hidden);
  const sum = (list: readonly Keyed<Acc>[]): Paise => list.reduce((s, a) => s + (sums.get(a.key) ?? 0), 0);
  const rows = (list: readonly Keyed<Acc>[]) => (
    <section class="card list">
      {list.map((a) => (
        <Item
          key={a.key}
          lead={<Disc icon={a.type} />}
          title={a.name}
          sub={[kindName(a.type), a.last4].filter((t) => t && t !== a.name).join(' · ')}
          end={<Balance a={a} p={sums.get(a.key) ?? 0} />}
          onClick={() => go(`/accounts/${a.key}`)}
        />
      ))}
    </section>
  );
  const [spend, away] = [group(false), group(true)];
  return (
    <main class="screen">
      <Top title="Accounts" home="/plan">
        <Round icon="plus" label="New account" onClick={() => go('/accounts/new')} />
      </Top>
      {!all.length && (
        <Empty icon="bank" title="No account yet">
          <Act short onClick={() => go('/accounts/new')}>
            Add your bank
          </Act>
        </Empty>
      )}
      {spend.length > 0 && (
        <>
          <Heading title="To spend" p={sum(spend)} />
          {rows(spend)}
        </>
      )}
      {away.length > 0 && (
        <>
          <Heading title="Put away" p={sum(away)} />
          {rows(away)}
          <p class="label under-card">This money is never in the daily number.</p>
        </>
      )}
      {hidden.length > 0 && (
        <>
          <Heading title="Hidden" />
          {rows(hidden)}
        </>
      )}
    </main>
  );
};
const Heading = ({ title, p }: { title: string; p?: Paise }) => (
  <div class="section">
    <h2 class="head">{title}</h2>
    {p !== undefined && <Amount p={p} />}
  </div>
);

export const OneAccount = ({ id }: { id: string }) => {
  const a = book.value.accs.get(id);
  if (id === 'new') return <NewAccount />;
  if (a) return <Page a={a} />;
  return (
    <main class="screen">
      <Top title="" home="/accounts" />
      <Empty icon="bank" title="This account is not here">
        <Act short onClick={() => go('/accounts', true)}>
          All accounts
        </Act>
      </Empty>
    </main>
  );
};

type Asked = 'name' | 'last4';
/** The line over the screen for the name or the last digits. */
const useAsk = () => {
  const [on, setOn] = useState(false);
  const [what, setWhat] = useState<Asked>('name');
  const input = useRef<HTMLInputElement>(null);
  const ask = (w: Asked) => (): void => {
    input.current?.focus({ preventScroll: true });
    setWhat(w);
    setOn(true);
  };
  return { on, what, input, ask, stop: () => setOn(false) };
};
const LINE = { name: ['Name', 'HDFC, SBI, Paytm …'], last4: ['Last four digits', 'As in the messages of your bank'] } as const;
const digits = (t: string | undefined): string | undefined => t?.replace(/\D/g, '').slice(-4) || undefined;

const Page = ({ a }: { a: Keyed<Acc> }) => {
  const b = book.value;
  const p = balances(b).get(a.key) ?? 0;
  const [open, setOpen] = useState<'kind' | 'check' | null>(null);
  const line = useAsk();
  const list = find(b, { accs: [a.key] });
  const last = lastCheck(b, a.key);
  const usual = b.settings.acc === a.key;
  const set = (part: Partial<Acc>): void => void patch('acc', a.key, part);
  const hide = (): void => {
    if (p !== 0) say(`Move the ${money(Math.abs(p))} first. Then you can hide it.`);
    else {
      set({ hidden: true });
      say(`${a.name} hidden`, () => set({ hidden: undefined } as Partial<Acc>));
      back('/accounts');
    }
  };
  return (
    <main class="screen">
      <Top title={a.name} home="/accounts" />
      <div class="one-big">
        <Disc icon={a.type} />
        <Amount p={shownAs(a, p)} size="xl" />
        <span class="label">
          {a.type === 'card' ? 'to pay' : kindName(a.type)}
          {last && `, checked ${last.time > now() - 2 * 86_400_000 ? nearDay(dayAt(last.time), day.value).toLowerCase() : `on ${nearDay(dayAt(last.time), day.value)}`}`}
        </span>
      </div>
      <Act onClick={() => setOpen('check')}>Check the balance</Act>
      <section class="card fields below">
        <Field label="Name" value={a.name} onClick={line.ask('name')} />
        <Field label="Kind" value={kindName(a.type)} onClick={() => setOpen('kind')} />
        <Field label="Last digits" value={a.last4} hint="For bank messages" onClick={line.ask('last4')} />
        {a.type !== 'save' && !a.hidden && (
          <div class="field">
            <span class="grow two-lines">
              <span class="row">Use this one first</span>
              <span class="label">When you add something</span>
            </span>
            <Switch on={usual} label="Use this one first" onChange={(on) => on && void patch('settings', 'me', { acc: a.key })} />
          </div>
        )}
      </section>
      {list.length > 0 && (
        <>
          <Section title="Entries" more={list.length > SHOWN ? `All ${list.length}` : 'Filter'} onMore={() => showEntries({ accs: [a.key] })} />
          <section class="card list">
            {list.slice(0, SHOWN).map((e) => (
              <EntryRow key={e.key} e={e} whole dated />
            ))}
          </section>
        </>
      )}
      <div class="one-act">
        {a.hidden ? (
          <Act kind="soft" onClick={() => set({ hidden: undefined } as Partial<Acc>)}>
            Show it again
          </Act>
        ) : (
          !usual && (
            <Act kind="soft" onClick={hide}>
              Hide {a.name}
            </Act>
          )
        )}
      </div>
      <Line
        on={line.on}
        input={line.input}
        label={LINE[line.what][0]}
        hint={LINE[line.what][1]}
        value={a[line.what]}
        digits={line.what === 'last4'}
        onDone={(t) => {
          if (line.what === 'name' && t) set({ name: t });
          if (line.what === 'last4') set({ last4: digits(t) } as Partial<Acc>);
          line.stop();
        }}
      />
      {open === 'kind' && (
        <KindSheet
          value={a.type}
          onPick={(type) => {
            set({ type });
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'check' && <CheckSheet acc={a.key} onClose={() => setOpen(null)} />}
    </main>
  );
};
const SHOWN = 8;

const NewAccount = () => {
  const [type, setType] = useState<Acc['type']>('bank');
  const [paise, setPaise] = useState(0);
  const [text, setText] = useState<{ name?: string | undefined; last4?: string | undefined }>({});
  const [open, setOpen] = useState<'kind' | 'amount' | null>(null);
  const line = useAsk();
  const name = text.name ?? kindName(type);
  const save = (): void => {
    const b = book.peek();
    const key = newKey(now());
    const order = Math.max(0, ...[...b.accs.values()].map((a) => a.order)) + 1;
    void put('acc', key, { name, type, start: shownAs({ type } as Acc, paise), since: day.value, order, ...(text.last4 ? { last4: text.last4 } : {}) });
    if (!b.settings.acc && type !== 'save') void patch('settings', 'me', { acc: key });
    say(`${name} added`);
    back('/accounts');
  };
  return (
    <main class="flow">
      <Top title="New account" home="/accounts" />
      <button type="button" class="one-big" onClick={() => setOpen('amount')}>
        <span class={paise ? '' : 'none'}>
          <Amount p={paise} size="xl" />
        </span>
        <span class="label">{type === 'card' ? 'to pay now, tap to change' : 'in it now, tap to change'}</span>
      </button>
      <section class="card fields">
        <Field label="Kind" value={kindName(type)} onClick={() => setOpen('kind')} />
        <Field label="Name" value={text.name} hint={LINE.name[1]} onClick={line.ask('name')} />
        <Field label="Last digits" value={text.last4} hint="For bank messages" onClick={line.ask('last4')} />
      </section>
      <div class="foot">
        <Act onClick={save}>Add {name}</Act>
      </div>
      <Line
        on={line.on}
        input={line.input}
        label={LINE[line.what][0]}
        hint={LINE[line.what][1]}
        value={text[line.what]}
        digits={line.what === 'last4'}
        onDone={(t) => {
          setText({ ...text, [line.what]: line.what === 'last4' ? digits(t) : t });
          line.stop();
        }}
      />
      {open === 'kind' && (
        <KindSheet
          value={type}
          onPick={(t) => {
            setType(t);
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'amount' && (
        <AmountSheet
          title={type === 'card' ? 'How much is to pay on it?' : 'How much is in it now?'}
          start={paise}
          zero
          onDone={(p) => {
            setPaise(p);
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </main>
  );
};
