import '../styles/calendar.css';
import { useState } from 'preact/hooks';
import { addDays, addMonths, type Day, monthName, shortDay, weekday, weekdayName } from '../money/index.ts';
import { Icon } from './icon.tsx';

/** One month to pick a day from. `min` and `max` are the first and the last day that can be picked. */
export const Calendar = ({ value, today, min, max, onPick }: { value?: Day | undefined; today: Day; min?: Day; max?: Day; onPick: (d: Day) => void }) => {
  const [first, setFirst] = useState(`${(value ?? today).slice(0, 7)}-01`);
  const next = addMonths(first, 1);
  const days: Day[] = [];
  for (let d = first; d < next; d = addDays(d, 1)) days.push(d);
  return (
    <div class="calendar">
      <div class="between">
        <button type="button" class="step" aria-label="Month before" disabled={!!min && min >= first} onClick={() => setFirst(addMonths(first, -1))}>
          <Icon name="back" size={19} />
        </button>
        <span class="row">{monthName(first, today)}</span>
        <button type="button" class="step" aria-label="Next month" disabled={!!max && max < next} onClick={() => setFirst(next)}>
          <Icon name="next" size={19} />
        </button>
      </div>
      <div class="days">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={weekdayName(i)} class="tiny" aria-hidden="true">
            {weekdayName(i).slice(0, 1)}
          </span>
        ))}
        {days.map((d, i) => (
          <button
            type="button"
            key={d}
            style={i ? undefined : { gridColumnStart: weekday(d) + 1 }}
            class={d === today ? 'today' : ''}
            aria-pressed={d === value}
            aria-label={shortDay(d, today)}
            disabled={(!!min && d < min) || (!!max && d > max)}
            onClick={() => onPick(d)}
          >
            {Number(d.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
};
