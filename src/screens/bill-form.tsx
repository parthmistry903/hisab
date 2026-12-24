import { useRef, useState } from 'preact/hooks';
import { book, settings } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { LOCAL } from '../device/local.ts';
import { Calendar } from '../kit/calendar.tsx';
import { Act, Field, Segment, Stepper } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { addDays, type Bill, catFor, type Day, dayName, everyWords, nextDues, remindWords, shortDay, timesLeft } from '../money/index.ts';
import { go } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { BigAmount } from './form.tsx';
import { AccSheet, CatSheet, Chosen, Line } from './pick.tsx';

/** The category a kind of bill starts with. */
export const CAT_OF: Record<Bill['kind'], string> = { bill: 'bills', sub: 'fun', in: 'salary' };
const REMIND = [undefined, 0, 1, 2, 3, 7] as const;
type Asking = 'amount' | 'every' | 'first' | 'until' | 'acc' | 'cat' | 'remind';

/** All fields of a bill. The same for a new one, where they are kept until he adds it, and an old one, where each change is saved at once. */
export const BillForm = ({ b, next, onChange }: { b: Bill; next: Day; onChange: (part: { [K in keyof Bill]?: Bill[K] | undefined }) => void }) => {
  const [ask, setAsk] = useState<Asking | null>(null);
  const [naming, setNaming] = useState(false);
  const chosen = useRef(false);
  const name = useRef<HTMLInputElement>(null);
  const done = (): void => setAsk(null);
  const set = (part: Parameters<typeof onChange>[0]): void => {
    onChange(part);
    done();
  };
  const cat = book.value.cats.get(b.cat);
  const dues = nextDues(b, next);
  const left = timesLeft(b, next);
  return (
    <>
      <BigAmount p={b.paise} note={b.kind === 'in' ? 'comes in' : everyWords(b.every)} onClick={() => setAsk('amount')} />
      <Segment
        label="Kind"
        onPage
        value={b.kind}
        options={[
          ['bill', 'Bill'],
          ['sub', 'Subscription'],
          ['in', 'Comes in'],
        ]}
        onChange={(kind) => {
          const other = (kind === 'in') !== (b.kind === 'in') || !chosen.current;
          set({ kind, ...(other ? { cat: CAT_OF[kind] } : {}) });
        }}
      />
      <section class="card fields">
        <Field
          label="Name"
          value={b.name}
          hint="Rent, Wi-Fi, Netflix"
          onClick={() => {
            name.current?.focus({ preventScroll: true });
            setNaming(true);
          }}
        />
        <Field label="Repeats" value={everyWords(b.every)} onClick={() => setAsk('every')} />
        <Field label="Next time" value={dayName(next, day.value)} onClick={() => setAsk('first')} />
        <Field label="Ends" value={b.until && `${shortDay(b.until, day.value)}, ${left === 1 ? 'once more' : `${left} more times`}`} hint="Never" onClick={() => setAsk('until')} />
        <Field label={b.kind === 'in' ? 'Goes to' : 'Paid from'} value={book.value.accs.get(b.acc)?.name} hint="Choose" onClick={() => setAsk('acc')} />
        <Field label="Category" value={cat?.name ?? 'Other'} onClick={() => setAsk('cat')} />
        {!LOCAL && <Field label="Reminder" value={b.remind === undefined ? '' : remindWords(b.remind)} hint="None" onClick={() => setAsk('remind')} />}
      </section>
      <p class="label after">
        {dues.length ? `${b.kind === 'in' ? 'Comes' : 'Due'} ${dues.map((d) => shortDay(d, day.value)).join(', ')}${dues.length < 3 ? ', then it is over' : ''}.` : 'It is over.'}
        {!LOCAL && b.remind !== undefined && !settings.value.remind?.on && (
          <button type="button" class="to-remind" onClick={() => go('/settings/reminders')}>
            Reminders are off. Turn them on in Settings
          </button>
        )}
      </p>

      <Line
        on={naming}
        input={name}
        label="Name of the bill"
        hint="Rent, Wi-Fi, Netflix"
        value={b.name}
        onDone={(text) => {
          setNaming(false);
          if (!text) return;
          const guess = chosen.current || b.kind === 'in' ? undefined : catFor(book.value, text);
          onChange({ name: text, ...(guess ? { cat: guess } : {}) });
        }}
      />
      {ask === 'amount' && (
        <AmountSheet
          title="How much each time?"
          start={b.paise}
          line={() => (b.name ? b.name : 'Each time it is due')}
          act="Done"
          onDone={(paise) => set({ paise })}
          onClose={done}
        />
      )}
      {ask === 'every' && <EverySheet b={b} next={next} onDone={(every) => set({ every })} onClose={done} />}
      {ask === 'first' && (
        <Sheet title="When is it due next?" onClose={done}>
          <Calendar value={next} today={day.value} min={addDays(day.value, -20)} onPick={(first) => set({ first })} />
        </Sheet>
      )}
      {ask === 'until' && (
        <Sheet title="When is the last time?" onClose={done}>
          <Calendar value={b.until} today={day.value} min={next} onPick={(until) => set({ until })} />
          <div class="sheet-acts">
            <Act kind="soft" onClick={() => set({ until: undefined })}>
              It never ends
            </Act>
          </div>
        </Sheet>
      )}
      {ask === 'acc' && <AccSheet title={b.kind === 'in' ? 'Where does it go?' : 'Paid from'} value={b.acc} onPick={(acc) => set({ acc })} onClose={done} />}
      {ask === 'cat' && (
        <CatSheet
          title="Which category?"
          kind={b.kind === 'in' ? 'in' : 'out'}
          value={b.cat}
          onPick={(cat) => {
            chosen.current = true;
            set({ cat });
          }}
          onClose={done}
        />
      )}
      {ask === 'remind' && (
        <Sheet title="Remind me" onClose={done}>
          {REMIND.map((n) => (
            <button type="button" class="field" key={String(n)} onClick={() => set({ remind: n })}>
              <span class="row grow">{n === undefined ? 'No reminder' : remindWords(n)}</span>
              <Chosen on={b.remind === n} />
            </button>
          ))}
        </Sheet>
      )}
    </>
  );
};

const EverySheet = ({ b, next, onDone, onClose }: { b: Bill; next: Day; onDone: (every: Bill['every']) => void; onClose: () => void }) => {
  const [every, setEvery] = useState(b.every);
  const step = (d: number) => (every.n + d >= 1 && every.n + d <= 12 ? () => setEvery({ ...every, n: every.n + d }) : undefined);
  const { until: _, ...rest } = b;
  return (
    <Sheet title="How often?" onClose={onClose}>
      <div class="how-often">
        <Stepper label="how many" less={step(-1)} more={step(1)}>
          <span class="head">{everyWords(every)}</span>
        </Stepper>
        <Segment
          label="Unit"
          value={every.unit}
          options={[
            ['week', 'Weeks'],
            ['month', 'Months'],
            ['year', 'Years'],
          ]}
          onChange={(unit) => setEvery({ ...every, unit })}
        />
        <p class="label">
          {nextDues({ ...rest, first: next, every }, next)
            .map((d) => shortDay(d, day.value))
            .join(', ')}
        </p>
      </div>
      <div class="sheet-acts">
        <Act onClick={() => onDone(every)}>Done</Act>
      </div>
    </Sheet>
  );
};
