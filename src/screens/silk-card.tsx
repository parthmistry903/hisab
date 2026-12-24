import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { safe } from '../data/safe.ts';
import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { inside } from '../device/look.ts';
import { fitSize } from '../kit/amount.tsx';
import { useHold } from '../kit/chart.tsx';
import { Roll } from '../kit/roll.tsx';
import {
  type Book,
  type Day,
  heat,
  MOOD_WORD,
  type Mood,
  money,
  monthLine,
  numberLabel,
  paydayLine,
  type Safe,
  safeToSpend,
  shortDay,
  weekday,
  weekdayName,
  whole,
} from '../money/index.ts';

const HIGH = 84;

/** His month, one mark for each day: a bar for what was spent, a dot for a day to come, a ring when a bill is due. Below it the ends of his month, or the day under his finger. */
const Strip = ({ b, s, today, grow, onDay }: { b: Book; s: Safe; today: Day; grow: boolean; onDay?: (d: Day) => void }) => {
  // The silk has 2 px more on each side than a card
  const w = inside.value - 4;
  const list = useMemo(() => heat(b, s.period, today), [b, s.period.from, today]);
  const step = w / list.length;
  const { at, hold } = useHold(
    (x) => Math.min(list.length - 1, Math.max(0, Math.floor(x / step))),
    (i) => {
      const d = list[i];
      if (d && !d.future) onDay?.(d.day);
    },
  );
  const top = s.even > 0 ? s.even * 3 : Math.max(1, ...list.map((d) => d.paise));
  const y = (p: number): number => HIGH - 3 - Math.min(1, Math.max(0, p) / top) * (HIGH - 8);
  const due = new Set(s.bills.map((x) => x.day));
  // Days before he wrote anything down are dots too: nothing is known about them
  const first = b.entries.at(-1)?.day ?? today;
  const held = at === null ? undefined : list[at];
  return (
    <>
      <svg class={`strip${grow ? ' grow' : ''}`} width={w} height={HIGH} role="img" aria-label={`What you spent each day. An even day is ${whole(s.even)}.`} {...hold}>
        <rect width={w} height={HIGH} fill="transparent" />
        {s.even > 0 && <line class="even" x1={0} x2={w} y1={y(s.even)} y2={y(s.even)} />}
        {list.map((d, i) => {
          const x = i * step + step / 2;
          const on = i === at ? ' on' : '';
          if (d.future) return <circle key={d.day} class={(due.has(d.day) ? 'bill' : 'ahead') + on} cx={x} cy={HIGH - 4} r={due.has(d.day) ? 3.4 : i === at ? 3 : 2} />;
          if (d.day < first) return <circle key={d.day} class={`ahead${on}`} cx={x} cy={HIGH - 4} r={2} />;
          const t = Math.min(y(d.paise), HIGH - 6);
          return (
            <rect key={d.day} class={(d.day === today ? 'now' : 'past') + on} x={x - 3} y={t} width={6} height={HIGH - t - 1} rx={3} style={grow ? { '--i': i } : undefined} />
          );
        })}
      </svg>
      <div class={`strip-foot tiny${held ? ' held' : ''}`}>
        <span class="cut">{held ? words(held, s) : shortDay(s.period.from)}</span>
        {!held && <span>{paydayLine(s)}</span>}
      </div>
    </>
  );
};
/** Sat 16 Jan · ₹900 */
const words = (d: { day: Day; paise: number; future: boolean }, s: Safe): string => {
  const bills = s.bills.filter((x) => x.day === d.day).map((x) => `${x.bill.name} ${money(x.bill.paise)}`);
  return `${weekdayName(weekday(d.day)).slice(0, 3)} ${shortDay(d.day)} · ${d.future ? bills.join(', ') || 'Still to come' : money(d.paise)}`;
};

/** When the mood changes, the old cloth lies over the new one and fades. */
const OldSilk = ({ mood }: { mood: Mood }) => {
  const last = useRef(mood);
  const [old, setOld] = useState<Mood | null>(null);
  useLayoutEffect(() => {
    if (last.current === mood) return;
    setOld(last.current);
    last.current = mood;
  }, [mood]);
  return old && old !== mood ? <i class="silk-old" key={old + mood} data-mood={old} onAnimationEnd={() => setOld(null)} /> : null;
};

const GROWN = 'hisab-grown';
/** The bars grow when he opens Today for the first time on a day, and always in Start. */
const useGrow = (today: Day, always: boolean): boolean =>
  useMemo(() => {
    try {
      if (!always && localStorage.getItem(GROWN) === today) return false;
      if (!always) localStorage.setItem(GROWN, today);
      return true;
    } catch {
      return false;
    }
  }, []);

/**
 * The card with the daily number. Without `from` it shows his real book. Start gives a book of its own to show the first number,
 * and leaves `onDay` out, so a tap on a day does nothing.
 */
export const SilkCard = ({ from, onDay }: { from?: Book; onDay?: (d: Day) => void }) => {
  const b = from ?? book.value;
  const today = day.value;
  const grow = useGrow(today, !!from);
  const s = from ? safeToSpend(from, today) : safe.value;
  return (
    <section class="silk" data-mood={s.mood} aria-label={numberLabel(s)} style={{ '--fit': `${fitSize(money(Math.abs(s.now)), inside.value - 4, 92)}px` }}>
      <OldSilk mood={s.mood} />
      <div class="between">
        <span class="label">{numberLabel(s)}</span>
        <span class="silk-tag">{MOOD_WORD[s.mood]}</span>
      </div>
      <Roll class="hero" text={money(Math.abs(s.now))} value={s.now} />
      <p class="body">{monthLine(b, today, s)}</p>
      <Strip b={b} s={s} today={today} grow={grow} {...(onDay ? { onDay } : {})} />
    </section>
  );
};
