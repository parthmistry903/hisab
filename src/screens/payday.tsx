import { useState } from 'preact/hooks';
import { payBill, writePayday } from '../data/acts.ts';
import { book } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { inside } from '../device/look.ts';
import { Amount, fitSize } from '../kit/amount.tsx';
import { Act, Disc, Item, Pill, Round, Stepper } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import { type Choice, goalSums, longDay, money, outcomeOf, type Payday as Plan, paydayOf, periodName, whole, writesOf } from '../money/index.ts';
import { back, go } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { goalHue } from './goal-card.tsx';
import { When } from './when.tsx';

/** One tap on − or + in "Set aside". */
const STEP = 500_00;
type Asking = 'bills' | 'aside' | 'keep' | 'live' | { goal: string };

/** What came in, on the green silk. When his salary is not written down yet, it asks. */
const Came = ({ p }: { p: Plan }) => {
  const [open] = p.open;
  const all = book.value.entries.filter((e) => e.type === 'in' && !e.refund && e.day >= p.period.from && e.day <= p.period.to);
  const one = all.length === 1 ? all[0] : undefined;
  const name = one?.name ?? book.value.cats.get(one?.cat ?? '')?.name;
  const title = p.parts.from === 'had' ? 'In your accounts' : p.parts.from === 'coming' ? `${open?.bill.name ?? 'Your money'} is on its way` : name ? `${name} came in` : 'Came in';
  return (
    <section class="silk came" data-mood="payday" style={{ '--fit': `${fitSize(money(p.parts.whole), inside.value - 4, 66)}px` }}>
      <div class="between">
        <span class="label">{title}</span>
        <span class="silk-tag">{p.done ? periodName(p.period) : 'New month'}</span>
      </div>
      <Amount p={p.parts.whole} size="xl" />
      {open ? (
        <div class="between">
          <p class="body">{`Did ${money(open.bill.paise)} come?`}</p>
          <button type="button" class="silk-act" onClick={() => payBill(open.bill, open.day)}>
            Yes, it came
          </button>
        </div>
      ) : (
        <p class="body">{p.done ? 'You can change it at any time.' : 'Decide once, then every day has its number.'}</p>
      )}
    </section>
  );
};

/** Two minutes once a month. Everything stands there already, he only changes what is different this time. */
export const Payday = () => {
  const b = book.value;
  const today = day.value;
  const p = paydayOf(b, today);
  const [own, setOwn] = useState<Partial<Choice>>({});
  const [ask, setAsk] = useState<Asking | null>(null);
  const aside = { ...p.start.aside, ...own.aside };
  const sum = Object.values(aside).reduce((s, x) => s + x, 0);
  // What he lives on follows the rest until he says a number himself
  const usual = p.done ? undefined : Math.min(p.start.live, Math.max(0, Math.floor((p.parts.whole - p.parts.bills - sum) / 100_00) * 100_00));
  const c: Choice = { aside, keep: own.keep ?? p.start.keep, live: own.live ?? usual ?? p.start.live };
  const o = outcomeOf(b, today, p, c);
  const goals = b.goals.filter((g) => !g.done);
  const close = (): void => setAsk(null);
  const setGoal = (key: string, paise: number): void => setOwn({ ...own, aside: { ...own.aside, [key]: Math.max(0, paise) } });
  const paid = p.parts.bills - p.bills.reduce((s, d) => s + d.bill.paise, 0);
  const goal = typeof ask === 'object' && ask ? goals.find((g) => g.key === ask.goal) : undefined;
  const missing = (key: string): number => {
    const g = goals.find((x) => x.key === key);
    // What it needs in all, without what is planned for this month already
    return g ? Math.max(0, g.paise - (goalSums(b).get(key) ?? 0) + (p.done ? (p.start.aside[key] ?? 0) : 0)) : 0;
  };
  return (
    <main class="flow">
      <header class="top">
        <Round icon="x" label="Later" onClick={() => back('/')} />
        <h1 class="label">{longDay(today)}</h1>
        <span class="beside" />
      </header>
      <Came p={p} />
      <section class="card list way">
        <Item
          lead={<Disc icon="bolt" hue="amber" />}
          title="Bills"
          sub={p.bills.length ? `${p.bills.length} until ${longDay(p.period.to)}` : paid > 0 ? 'All paid' : 'None this month'}
          end={<Amount p={-p.parts.bills} />}
          onClick={() => setAsk('bills')}
        />
        <Item
          lead={<Disc icon="save" hue="violet" />}
          title="Set aside"
          sub={goals.length ? goals.map((g) => g.name).join(', ') : 'Add a goal'}
          end={<Amount p={-sum} />}
          onClick={() => (goals.length ? setAsk('aside') : go('/goals/new'))}
        />
        <Item lead={<Disc icon="shield" hue="grey" />} title="Do not touch" sub="Always stays in the bank" end={<Amount p={c.keep} />} onClick={() => setAsk('keep')} />
      </section>
      <section class="card">
        <div class="between">
          <span class="label">To live on</span>
          <Pill inCard icon="note" onClick={() => setAsk('live')}>
            Change
          </Pill>
        </div>
        <div class="between live">
          <Amount p={c.live} size="num" />
          <span class="row" aria-live="polite">{`${whole(o.perDay)} a day`}</span>
        </div>
        {o.rest < 0 ? (
          <p class="label careful">{`${whole(-o.rest)} more than ${p.parts.from === 'had' ? 'you have' : p.parts.from === 'coming' ? 'comes in' : 'came in'}`}</p>
        ) : (
          o.rest >= 100_00 && <p class="label">{`${whole(o.rest)} is left without a plan`}</p>
        )}
      </section>
      <div class="foot">
        <Act
          onClick={() => {
            const undo = writePayday(writesOf(b, today, p, c, now()));
            say(p.done ? 'Changed' : `${periodName(p.period)} is planned`, undo);
            back('/');
          }}
        >
          {p.done ? 'Save the changes' : 'Start the month'}
        </Act>
      </div>

      {ask === 'bills' && (
        <Sheet title={`Bills until ${longDay(p.period.to)}`} onClose={close}>
          {p.bills.map((d) => (
            <Item key={d.bill.key + d.day} lead={<When d={d.day} />} title={d.bill.name} end={<Amount p={d.bill.paise} />} onClick={() => go(`/bills/${d.bill.key}`)} />
          ))}
          {!p.bills.length && <p class="body ink-2">Nothing is open.</p>}
          {paid > 0 && (
            <div class="between paid-already">
              <span class="label">Paid already</span>
              <Amount p={paid} />
            </div>
          )}
          <div class="sheet-acts">
            <Act kind="soft" onClick={() => go('/bills/new')}>
              Add a bill
            </Act>
          </div>
        </Sheet>
      )}
      {ask === 'aside' && (
        <Sheet title="Set aside this month" onClose={close}>
          {goals.map((g) => {
            const x = aside[g.key] ?? 0;
            const most = missing(g.key);
            return (
              <div class="set-aside" key={g.key}>
                <Disc icon={g.icon} hue={goalHue(g)} />
                <span class="grow">
                  <span class="row cut">{g.name}</span>
                  <Stepper label={g.name} less={x > 0 ? () => setGoal(g.key, x - STEP) : undefined} more={x < most ? () => setGoal(g.key, Math.min(most, x + STEP)) : undefined}>
                    <button type="button" class="typed" aria-label={`Type the amount for ${g.name}, now ${money(x)}`} onClick={() => setAsk({ goal: g.key })}>
                      <Amount p={x} />
                    </button>
                  </Stepper>
                </span>
              </div>
            );
          })}
          <div class="between paid-already">
            <span class="label">{o.perDay > 0 ? `Leaves ${whole(o.perDay)} a day` : 'Nothing is left for the days'}</span>
            <Amount p={sum} />
          </div>
          <div class="sheet-acts">
            <Act onClick={close}>Done</Act>
          </div>
        </Sheet>
      )}
      {goal && (
        <AmountSheet
          title={`For ${goal.name}`}
          start={aside[goal.key]}
          zero
          act="Done"
          line={() => `${money(missing(goal.key))} to go`}
          onDone={(x) => {
            setGoal(goal.key, x);
            setAsk('aside');
          }}
          onClose={() => setAsk('aside')}
        />
      )}
      {ask === 'keep' && (
        <AmountSheet
          title="Do not touch"
          start={c.keep}
          zero
          act="Done"
          line={() => 'Never counted as money to spend'}
          onDone={(keep) => {
            setOwn({ ...own, keep });
            close();
          }}
          onClose={close}
        />
      )}
      {ask === 'live' && (
        <AmountSheet
          title="To live on"
          start={c.live}
          zero
          act="Done"
          line={(live) => {
            const then = outcomeOf(b, today, p, { ...c, live });
            return then.rest < 0 ? (
              <span class="careful">{`${whole(-then.rest)} more than there is. ${whole(then.perDay)} a day`}</span>
            ) : (
              `${whole(then.perDay)} a day, without bills`
            );
          }}
          hint={o.left > 0 ? ['All that is left,', Math.floor(o.left / 100) * 100] : undefined}
          onDone={(live) => {
            setOwn({ ...own, live });
            close();
          }}
          onClose={close}
        />
      )}
    </main>
  );
};
