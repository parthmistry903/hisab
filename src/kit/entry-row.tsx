import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { clockAt, type Entry, type Keyed, nearDay, ownOf } from '../money/index.ts';
import { go } from '../router.tsx';
import { Amount } from './amount.tsx';
import { Disc, Face, Item } from './kit.tsx';

/** One entry in a list, the same everywhere. A tap opens it. `whole` shows what was paid instead of his own share, `dated` the day instead of the time. */
export const EntryRow = ({ e, whole, dated }: { e: Keyed<Entry>; whole?: boolean; dated?: boolean }) => {
  const b = book.value;
  const cat = b.cats.get(e.cat ?? '') ?? b.cats.get('other');
  const person = (k?: string): string => (k ? (b.people.get(k)?.name ?? 'Friend') : '');
  const who = person(e.person);
  const friends = Object.keys(e.shares ?? {}).length;
  const spent = e.type === 'out';
  const plus = e.type === 'in' || e.type === 'got';
  const quiet = e.type === 'move' || e.type === 'save';
  const named = {
    out: cat?.name,
    in: cat?.name,
    move: `To ${b.accs.get(e.to ?? '')?.name ?? 'account'}`,
    save: `For ${b.goals.find((g) => g.key === e.goal)?.name ?? 'a goal'}`,
    gave: `To ${who}`,
    got: `From ${who}`,
  }[e.type];
  const what = friends ? `Split with ${friends}` : e.paidBy ? `${person(e.paidBy)} paid` : e.name && (spent || e.type === 'in') ? cat?.name : undefined;
  return (
    <Item
      lead={who ? <Face name={who} /> : quiet ? <Disc icon={e.type === 'move' ? 'move' : 'save'} /> : <Disc icon={cat?.icon ?? 'dots'} hue={cat?.hue} />}
      title={e.name ?? named}
      sub={[what, !dated && b.accs.get(e.acc ?? '')?.name, dated ? nearDay(e.day, day.value) : clockAt(e.time)].filter(Boolean).join(' · ')}
      onClick={() => go(`/entries/${e.key}`)}
      end={
        <span class={plus ? 'in' : quiet ? 'ink-2' : ''}>
          <Amount p={spent && !whole ? ownOf(e) : e.paise} plus={plus} />
        </span>
      }
    />
  );
};
