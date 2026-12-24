import { useRef, useState } from 'preact/hooks';
import { changeCat } from '../data/acts.ts';
import { newKey } from '../data/records.ts';
import { book, putAll, remove } from '../data/store.ts';
import { now } from '../device/clock.ts';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Empty, Field, Item, Round, Section, Segment, Stepper, Switch, Top } from '../kit/kit.tsx';
import { say } from '../kit/toast.tsx';
import { type Cat, type Hue, type Keyed, MOST_CATS, money } from '../money/index.ts';
import { back, go } from '../router.tsx';
import { IconSheet, Picture } from './icon-sheet.tsx';
import { Line } from './pick.tsx';

const HUES: readonly (readonly [Hue, string])[] = [
  ['coral', 'Coral'],
  ['amber', 'Amber'],
  ['lime', 'Lime'],
  ['green', 'Green'],
  ['teal', 'Teal'],
  ['blue', 'Blue'],
  ['violet', 'Violet'],
  ['pink', 'Pink'],
];
const listOf = (kind: Cat['for']): Keyed<Cat>[] => [...book.value.cats.values()].filter((c) => c.for === kind && !c.hidden);

export const Categories = () => {
  const [out, income] = [listOf('out'), listOf('in')];
  const hidden = [...book.value.cats.values()].filter((c) => c.hidden);
  const list = (cats: Keyed<Cat>[]) => (
    <section class="card list">
      {cats.map((c) => (
        <Item
          key={c.key}
          lead={<Disc icon={c.icon} hue={c.hue} />}
          title={c.name}
          sub={c.limit ? `Limit ${money(c.limit)}` : undefined}
          end={
            <span class="ink-2">
              <Icon name="next" size={17} />
            </span>
          }
          onClick={() => go(`/settings/categories/${c.key}`)}
        />
      ))}
    </section>
  );
  return (
    <main class="screen">
      <Top title="Categories" home="/settings">
        <Round
          icon="plus"
          label="New category"
          onClick={() => (out.length < MOST_CATS || income.length < MOST_CATS ? go('/settings/categories/new') : say(`${MOST_CATS} are enough. Hide one first.`))}
        />
      </Top>
      {list(out)}
      <Section title="Money that comes in" />
      {list(income)}
      {hidden.length > 0 && (
        <>
          <Section title="Hidden" />
          {list(hidden)}
        </>
      )}
      <p class="label after">What you have spent stays where it is, also when you hide or rename a category.</p>
    </main>
  );
};

/** Name, picture and colour, the same for a new one and an old one. */
const Look = ({ c, onChange }: { c: Cat; onChange: (part: Partial<Cat>) => void }) => {
  const [naming, setNaming] = useState(false);
  const [icons, setIcons] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  return (
    <>
      <div class="cat-big" data-hue={c.hue}>
        <button type="button" class="disc" aria-label="Change the picture" onClick={() => setIcons(true)}>
          <Icon name={c.icon} size={34} />
        </button>
      </div>
      <section class="card fields">
        <Field
          label="Name"
          value={c.name}
          hint="Pets, gifts, fuel"
          onClick={() => {
            name.current?.focus({ preventScroll: true });
            setNaming(true);
          }}
        />
        <Field label="Picture" value={<Picture icon={c.icon} />} onClick={() => setIcons(true)} />
        <div class="hues" role="radiogroup" aria-label="Colour">
          {HUES.map(([h, words]) => (
            // biome-ignore lint/a11y/useSemanticElements: a round spot of colour
            <button type="button" key={h} role="radio" aria-checked={c.hue === h} aria-label={words} data-hue={h} onClick={() => onChange({ hue: h })}>
              {c.hue === h && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      </section>
      <Line
        on={naming}
        input={name}
        label="Name of the category"
        hint="Pets, gifts, fuel"
        value={c.name}
        onDone={(text) => {
          setNaming(false);
          if (text) onChange({ name: text.slice(0, 24) });
        }}
      />
      {icons && (
        <IconSheet
          value={c.icon}
          onPick={(icon) => {
            onChange({ icon });
            setIcons(false);
          }}
          onClose={() => setIcons(false)}
        />
      )}
    </>
  );
};

const NewCategory = () => {
  const [c, setC] = useState<Cat>({ name: '', icon: 'gift', hue: 'teal', order: 0, for: listOf('out').length < MOST_CATS ? 'out' : 'in' });
  const full = listOf(c.for).length >= MOST_CATS;
  return (
    <main class="screen with-act">
      <Top title="New category" home="/settings/categories" />
      <Look c={c} onChange={(part) => setC((old) => ({ ...old, ...part }))} />
      <div class="below">
        <Segment
          label="Kind"
          onPage
          value={c.for}
          options={[
            ['out', 'For spending'],
            ['in', 'Comes in'],
          ]}
          onChange={(kind) => setC({ ...c, for: kind })}
        />
      </div>
      <div class="act-foot">
        <Act
          disabled={!c.name || full}
          onClick={() => {
            const key = newKey(now());
            // "Other" stays the last one
            const order = Math.max(0, ...listOf(c.for).flatMap((x) => (x.key === 'other' ? [] : [x.order]))) + 1;
            void putAll([['cat', key, { ...c, order: Math.min(order, 98) }]]);
            say(`${c.name} added`, () => void remove(['cat', key]));
            back('/settings/categories');
          }}
        >
          {full ? `${MOST_CATS} are enough` : !c.name ? 'Give it a name' : 'Add'}
        </Act>
      </div>
    </main>
  );
};

const OldCategory = ({ c }: { c: Keyed<Cat> }) => {
  const b = book.value;
  const list = listOf(c.for).filter((x) => x.key !== 'other');
  const at = list.findIndex((x) => x.key === c.key);
  const times = b.entries.filter((e) => e.cat === c.key).length;
  /** Changes places with the one beside it. All of them get a clean order, so two can never have the same. */
  const step = (d: number): (() => void) | undefined => {
    const other = list[at + d];
    if (at < 0 || !other) return undefined;
    return () => {
      const next = list.toSpliced(at, 1).toSpliced(at + d, 0, c);
      void putAll(next.map((x, i) => ['cat', x.key, (({ key: _, ...data }) => ({ ...data, order: i + 1 }))(x)] as const));
    };
  };
  return (
    <main class="screen">
      <Top title={c.name} home="/settings/categories" />
      <Look c={c} onChange={(part) => changeCat(c.key, part)} />
      {c.key !== 'other' && (
        <section class="card fields below">
          {!c.hidden && (
            <div class="field">
              <span class="row grow">Place in lists</span>
              <Stepper label="place" less={step(-1)} more={step(1)}>
                {`${at + 1} of ${list.length}`}
              </Stepper>
            </div>
          )}
          <div class="field">
            <span class="grow hide-words">
              <span class="row">Hide it</span>
              <span class="label">{times ? `Its ${times === 1 ? 'entry stays' : `${times} entries stay`}` : 'Nothing is in it yet'}</span>
            </span>
            <Switch
              on={!!c.hidden}
              label="Hide it"
              onChange={(on) => {
                if (!on && list.length >= MOST_CATS) say(`${MOST_CATS} are enough. Hide another one first.`);
                else changeCat(c.key, { hidden: on ? true : undefined });
              }}
            />
          </div>
        </section>
      )}
    </main>
  );
};
export const OneCategory = ({ id }: { id: string }) => {
  if (id === 'new') return <NewCategory />;
  const c = book.value.cats.get(id);
  return c ? (
    <OldCategory c={c} />
  ) : (
    <main class="screen">
      <Top title="" home="/settings/categories" />
      <Empty icon="dots" title="This category is not here" />
    </main>
  );
};
