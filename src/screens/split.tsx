import '../styles/split.css';
import { useMemo, useRef, useState } from 'preact/hooks';
import { book } from '../data/store.ts';
import { Amount, Typed } from '../kit/amount.tsx';
import { Act, Face, Pad, Pill, Segment } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { equalParts, money, type Paise, press, rankPeople, type Split, splitUp, typed } from '../money/index.ts';
import { NewFriend } from './pick.tsx';

type How = Split['how'];
const text = (p: Paise | undefined): string => (p ? String(p / 100) : '');

/** Who was there and who owes what. `paise` is the whole amount. `undefined` means not shared at all. */
export const SplitSheet = ({ paise, value, onDone, onClose }: { paise: Paise; value?: Split | undefined; onDone: (s: Split | undefined) => void; onClose: () => void }) => {
  const b = book.value;
  // The order stays while the sheet is open, only a new friend comes to the front
  const [people, setPeople] = useState(() => rankPeople(book.peek()));
  const [how, setHow] = useState<How>(value?.how ?? 'equal');
  const [who, setWho] = useState<readonly string[]>(value?.how === 'equal' ? value.who : value?.how === 'own' ? Object.keys(value.own) : []);
  const [own, setOwn] = useState<Record<string, string>>(() => (value?.how === 'own' ? Object.fromEntries(Object.entries(value.own).map(([k, p]) => [k, text(p)])) : {}));
  const [by, setBy] = useState<string | undefined>(value?.how === 'they' ? value.by : undefined);
  const [mine, setMine] = useState(value?.how === 'they' ? text(value.mine) : '');
  const [at, setAt] = useState<string | undefined>(value?.how === 'own' ? Object.keys(value.own)[0] : undefined);
  const [adding, setAdding] = useState(!people.length);
  const input = useRef<HTMLInputElement>(null);
  /** The first digit after choosing somebody replaces what stood there. */
  const fresh = useRef(true);
  const name = (k: string): string => b.people.get(k)?.name ?? 'Friend';

  const parts = useMemo(() => equalParts(paise, who), [paise, who]);
  const owns = Object.fromEntries(Object.entries(own).map(([k, t]) => [k, typed(t)]));
  const split: Split | undefined =
    how === 'they'
      ? by
        ? { how, by, mine: typed(mine) }
        : undefined
      : how === 'own'
        ? { how, own: Object.fromEntries(Object.entries(owns).filter(([, p]) => p > 0)) }
        : { how, who };
  const up = split && splitUp(paise, split);
  const back = Object.values(up?.shares ?? {}).reduce((s, p) => s + p, 0);

  const change = (next: How): void => {
    setHow(next);
    fresh.current = true;
    // What he already told is taken along
    if (next === 'own' && how === 'equal') {
      setOwn(Object.fromEntries([...parts].slice(1).map(([k, p]) => [k, text(p)])));
      setAt(who[0] ?? people[0]);
    }
    if (next === 'equal' && how === 'own') setWho(Object.keys(owns).filter((k) => (owns[k] ?? 0) > 0));
    if (next === 'they') {
      if (!by && who.length === 1) setBy(who[0]);
      if (!mine) setMine(text(who.length ? parts.get('') : paise));
    }
  };
  const tap = (k: string): void => {
    if (how === 'equal') setWho(who.includes(k) ? who.filter((x) => x !== k) : [...who, k]);
    else if (how === 'they') setBy(k);
    else {
      setAt(k);
      fresh.current = true;
    }
  };
  const type = (old: string, next: string): string => {
    const t = fresh.current && next.length > old.length ? press('', next.slice(-1)) : next;
    fresh.current = false;
    return t;
  };
  /** Never more than the whole, whatever he types. */
  const typeOwn = (next: string): void => {
    if (!at) return;
    const t = type(own[at] ?? '', next);
    const others = Object.entries(owns).reduce((s, [k, p]) => s + (k === at ? 0 : p), 0);
    if (typed(t) + others <= paise) setOwn({ ...own, [at]: t });
  };
  const sentence = !people.length
    ? 'Who was there?'
    : how === 'they'
      ? by
        ? up
          ? `${money(up.paise)} counts as your spending. You owe it to ${name(by)}.`
          : 'How much of it was yours?'
        : 'Who paid?'
      : back
        ? `${money(paise - back)} counts as your spending. ${money(back)} is coming back.`
        : how === 'own'
          ? 'Tap a friend and type what they owe.'
          : 'Tap who was there.';
  const chosen = (k: string): boolean => (how === 'they' ? by === k : how === 'own' ? (owns[k] ?? 0) > 0 || at === k : who.includes(k));

  return (
    <Sheet title={`Split ${money(paise)}`} onClose={onClose} bare>
      <div class="sheet-top">
        <h2 class="head">Split {money(paise)}</h2>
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
      <NewFriend
        on={adding}
        input={input}
        onDone={(k) => {
          setAdding(false);
          setPeople((old) => [k, ...old.filter((x) => x !== k)]);
          if (how !== 'equal' || !who.includes(k)) tap(k);
        }}
      />
      {people.length > 0 && (
        <>
          <div class="split-who" data-how={how}>
            {people.map((k) => (
              <button type="button" key={k} aria-pressed={chosen(k)} data-at={how === 'own' && at === k} onClick={() => tap(k)}>
                <Face name={name(k)} />
                <span class="cut">{name(k)}</span>
                {how === 'own' && <span class="owes">{own[k] ? money(owns[k] ?? 0) : '₹0'}</span>}
              </button>
            ))}
          </div>
          <Segment
            label="How"
            value={how}
            options={[
              ['equal', 'Equally'],
              ['own', 'Own amounts'],
              ['they', 'They paid'],
            ]}
            onChange={change}
          />
        </>
      )}
      {how === 'equal' && who.length > 0 && (
        <div class="split-rows">
          {[...parts].map(([k, p]) => (
            <div class="field" key={k}>
              <span class="row grow cut">{k ? name(k) : 'You'}</span>
              <Amount p={p} />
            </div>
          ))}
        </div>
      )}
      {how === 'they' && by && (
        <div class="split-big">
          <Typed text={mine} caret />
        </div>
      )}
      <p class="label split-says" role="status">
        {sentence}
      </p>
      {how === 'own' && at && <Pad value={own[at] ?? ''} onChange={typeOwn} />}
      {how === 'they' && by && <Pad value={mine} onChange={(t) => setMine(type(mine, t))} />}
      <div class="sheet-acts">
        <Act disabled={how === 'they' ? !up : !people.length} onClick={() => onDone(back || up?.paidBy ? split : undefined)}>
          {back || how === 'they' ? 'Done' : 'Not shared'}
        </Act>
      </div>
    </Sheet>
  );
};
/** For a pill: "With 3", "Dev paid". Short, so it stays in sight next to the others. */
export const splitWords = (s: Split): string => {
  if (s.how === 'they') return `${book.value.people.get(s.by)?.name ?? 'A friend'} paid`;
  return `With ${s.how === 'equal' ? s.who.length : Object.keys(s.own).length}`;
};
