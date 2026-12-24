/** Small sheets to choose one thing. Add and One entry use the same ones. */
import '../styles/pick.css';
import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { addPerson } from '../data/acts.ts';
import { book } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { Calendar } from '../kit/calendar.tsx';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Face, Item, Pill, Round } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { type Acc, addDays, balances, type Cat, catFor, type Day, dayName, debts, goalSums, type Keyed, money, namesLike, periodOf, plain, regulars } from '../money/index.ts';

/** His accounts as pills, for a sheet that already has a pad. */
export const AccPills = ({ value, onPick }: { value?: string | undefined; onPick: (key: string) => void }) => (
  <div class="shelf acc-pills">
    {accs(value)
      .filter((a) => a.type !== 'save' || a.key === value)
      .map((a) => (
        <Pill key={a.key} inCard icon={accIcon(a.type)} on={a.key === value} onClick={() => onPick(a.key)}>
          {a.name}
        </Pill>
      ))}
  </div>
);
export const accIcon = (type?: Acc['type']): string => type ?? 'bank';
export const Chosen = ({ on }: { on: boolean }) => (on ? <Icon name="check" size={20} label="Chosen" /> : null);
/** Accounts he can choose: hidden ones only when they are already chosen. */
const accs = (keep?: string): Keyed<Acc>[] => [...book.value.accs.values()].filter((a) => !a.hidden || a.key === keep);

export const AccSheet = ({
  title,
  value,
  onPick,
  onClose,
  children,
}: {
  title: string;
  value?: string | undefined;
  onPick: (key: string) => void;
  onClose: () => void;
  children?: ComponentChildren;
}) => {
  const sums = balances(book.value);
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="choices">
        {accs(value).map((a) => (
          <Item
            key={a.key}
            lead={<Disc icon={accIcon(a.type)} />}
            title={a.name}
            sub={money(sums.get(a.key) ?? 0)}
            end={<Chosen on={a.key === value} />}
            onClick={() => onPick(a.key)}
          />
        ))}
      </div>
      {children}
    </Sheet>
  );
};

/** Not into the future, and back to the first day the app knows, but always through his whole month. */
export const firstDay = (): Day => {
  const month = periodOf(day.value, book.value.settings.payday).from;
  return [month, ...[...book.value.accs.values()].map((a) => a.since)].toSorted()[0] ?? month;
};
/** With `clock` it asks for the time too. */
export const DaySheet = ({
  value,
  clock,
  onPick,
  onClock,
  onClose,
}: {
  value: Day;
  clock?: string;
  onPick: (d: Day) => void;
  onClock?: (clock: string) => void;
  onClose: () => void;
}) => (
  <Sheet title={clock ? 'When?' : 'Which day?'} onClose={onClose}>
    <div class="line quick-days">
      {[day.value, addDays(day.value, -1), addDays(day.value, -2)].map((d) => (
        <Pill key={d} inCard on={d === value} onClick={() => onPick(d)}>
          {dayName(d, day.value).split(' ')[0]}
        </Pill>
      ))}
    </div>
    <Calendar value={value} today={day.value} min={firstDay()} max={day.value} onPick={onPick} />
    {clock && (
      <label class="field time">
        <span class="label grow">Time</span>
        <input type="time" value={clock} onChange={(e) => e.currentTarget.value && onClock?.(e.currentTarget.value)} />
      </label>
    )}
  </Sheet>
);

/** One place in the grid. A tap on it does everything. */
export const Place = ({ cat, likely, onClick }: { cat: Pick<Cat, 'name' | 'icon' | 'hue'>; likely?: boolean; onClick: () => void }) => (
  <button type="button" class={likely ? 'likely' : ''} onClick={onClick}>
    <Disc icon={cat.icon} hue={cat.hue} />
    <span class="place">{cat.name}</span>
  </button>
);
export const CatSheet = ({
  title,
  kind = 'out',
  value,
  order,
  onPick,
  onClose,
}: {
  title: string;
  kind?: Cat['for'];
  value?: string | undefined;
  order?: readonly string[];
  onPick: (key: string) => void;
  onClose: () => void;
}) => {
  const all = [...book.value.cats.values()].filter((c) => c.for === kind && (!c.hidden || c.key === value));
  const list = order ? all.toSorted((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) : all;
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="where">
        {list.map((c) => (
          <Place key={c.key} cat={c} likely={c.key === value} onClick={() => onPick(c.key)} />
        ))}
      </div>
    </Sheet>
  );
};

/** Asks only for a name. The field is always there, because an iPhone opens the keyboard only when `focus()` is called in the tap itself. */
export const NewFriend = ({ on, input, onDone }: { on: boolean; input: RefObject<HTMLInputElement | null>; onDone: (key: string) => void }) => {
  const [name, setName] = useState('');
  const save = (): void => {
    if (!name.trim()) return;
    input.current?.blur();
    setName('');
    onDone(addPerson(name));
  };
  return (
    <form
      class="new-friend"
      data-on={on}
      aria-hidden={!on}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label class="find">
        <Icon name="person" size={19} />
        <input
          ref={input}
          tabIndex={on ? 0 : -1}
          maxLength={40}
          placeholder="Name"
          aria-label="Name of your friend"
          autocomplete="off"
          enterkeyhint="done"
          value={name}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>
      <Act short disabled={!name.trim()} onClick={save}>
        Add
      </Act>
    </form>
  );
};
export const debtWords = (p: number): string => (p > 0 ? `owes you ${money(p)}` : p < 0 ? `you owe ${money(-p)}` : 'even');
const FriendRows = ({ value, onPick }: { value?: string | undefined; onPick: (key: string) => void }) => {
  const sums = debts(book.value);
  const people = [...book.value.people.values()].filter((p) => !p.hidden || p.key === value).toSorted((a, b) => Math.abs(sums.get(b.key) ?? 0) - Math.abs(sums.get(a.key) ?? 0));
  return (
    <>
      {people.map((p) => (
        <Item key={p.key} lead={<Face name={p.name} />} title={p.name} sub={debtWords(sums.get(p.key) ?? 0)} end={<Chosen on={p.key === value} />} onClick={() => onPick(p.key)} />
      ))}
    </>
  );
};
export const WhoSheet = ({ title, value, onPick, onClose }: { title: string; value?: string | undefined; onPick: (key: string) => void; onClose: () => void }) => {
  const [adding, setAdding] = useState(!book.value.people.size);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title={title} onClose={onClose} bare>
      <div class="sheet-top">
        <h2 class="head">{title}</h2>
        {!adding && (
          <Pill
            inCard
            icon="plus"
            onClick={() => {
              input.current?.focus({ preventScroll: true });
              setAdding(true);
            }}
          >
            Friend
          </Pill>
        )}
      </div>
      <div class="choices">
        <NewFriend on={adding} input={input} onDone={onPick} />
        <FriendRows value={value} onPick={onPick} />
      </div>
    </Sheet>
  );
};
/** Where moved money can go: another account, a goal, a friend. The answer is `acc:cash`, `goal:laptop` or `person:ravi`. */
export const ToSheet = ({
  value,
  from,
  noGoals,
  onPick,
  onClose,
}: {
  value?: string | undefined;
  from?: string | undefined;
  noGoals?: boolean;
  onPick: (to: string) => void;
  onClose: () => void;
}) => {
  const sums = balances(book.value);
  const saved = goalSums(book.value);
  const goals = noGoals ? [] : book.value.goals.filter((g) => !g.done);
  const [adding, setAdding] = useState(!book.value.people.size);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title="Where to?" onClose={onClose}>
      <div class="choices">
        {accs()
          .filter((a) => a.key !== from)
          .map((a) => (
            <Item
              key={a.key}
              lead={<Disc icon={accIcon(a.type)} />}
              title={a.name}
              sub={money(sums.get(a.key) ?? 0)}
              end={<Chosen on={value === `acc:${a.key}`} />}
              onClick={() => onPick(`acc:${a.key}`)}
            />
          ))}
        {goals.length > 0 && <p class="label group">Set aside for a goal</p>}
        {goals.map((g) => (
          <Item
            key={g.key}
            lead={<Disc icon={g.icon} hue="violet" />}
            title={g.name}
            sub={`${money(saved.get(g.key) ?? 0)} of ${money(g.paise)}`}
            end={<Chosen on={value === `goal:${g.key}`} />}
            onClick={() => onPick(`goal:${g.key}`)}
          />
        ))}
        <div class="group between">
          <p class="label">Give or pay back to a friend</p>
          {!adding && (
            <button
              type="button"
              class="more"
              onClick={() => {
                input.current?.focus({ preventScroll: true });
                setAdding(true);
              }}
            >
              New friend
            </button>
          )}
        </div>
        <NewFriend on={adding} input={input} onDone={(k) => onPick(`person:${k}`)} />
        <FriendRows value={value?.startsWith('person:') ? value.slice(7) : undefined} onPick={(k) => onPick(`person:${k}`)} />
      </div>
    </Sheet>
  );
};

/**
 * One line of text over the whole screen, with names he used before. The field is always there, only not visible,
 * because an iPhone opens the keyboard only when `focus()` is called in the tap itself: `input.current?.focus()`.
 */
export const Line = ({
  on,
  input,
  label,
  hint,
  value,
  names,
  digits,
  onDone,
}: {
  on: boolean;
  input: RefObject<HTMLInputElement | null>;
  label: string;
  hint: string;
  value?: string | undefined;
  /** Offers names he used before. */
  names?: boolean;
  /** Opens the keyboard with numbers. */
  digits?: boolean;
  /** `undefined` when it is empty. */
  onDone: (text: string | undefined) => void;
}) => {
  const [text, setText] = useState(value ?? '');
  // Before it is drawn, or it would write over his first letter
  useLayoutEffect(() => {
    if (on) setText(value ?? '');
  }, [on]);
  const b = book.value;
  const done = (t: string): void => {
    input.current?.blur();
    onDone(t.trim().replace(/\s+/g, ' ') || undefined);
  };
  const typing = text.trim() && plain(text) !== plain(value ?? '');
  const found = !on || !names ? [] : typing ? namesLike(b, text) : [...new Set(regulars(b, now(), day.value, 8).map((r) => r.name))].slice(0, 5);
  return (
    <div class="line-over" data-on={on} aria-hidden={!on}>
      <form
        class="line"
        onSubmit={(e) => {
          e.preventDefault();
          done(text);
        }}
      >
        <Round icon="back" label="Back" plain onClick={() => done(value ?? '')} />
        <label class="find grow">
          <input
            ref={input}
            tabIndex={on ? 0 : -1}
            maxLength={120}
            placeholder={hint}
            aria-label={label}
            autocomplete="off"
            autocapitalize="sentences"
            inputmode={digits ? 'numeric' : 'text'}
            enterkeyhint="done"
            value={text}
            onInput={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.stopPropagation();
              done(value ?? '');
            }}
          />
        </label>
        <Act short onClick={() => done(text)}>
          Done
        </Act>
      </form>
      <div class="choices">
        {found.map((n) => {
          const c = b.cats.get(catFor(b, n) ?? '');
          return <Item key={n} lead={<Disc icon={c?.icon ?? 'dots'} hue={c?.hue} small />} title={n} sub={c?.name} onClick={() => done(n)} />;
        })}
      </div>
    </div>
  );
};
