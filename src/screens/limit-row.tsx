import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { Disc, Meter } from '../kit/kit.tsx';
import { between, type LimitState, money, type Period, whole, within } from '../money/index.ts';

/** One category with a limit: what is left, how much is used, and a mark for where the month stands. */
export const LimitRow = ({ l, p, onClick }: { l: LimitState; p: Period; onClick: () => void }) => {
  const c = book.value.cats.get(l.cat);
  const at = within(day.value, p) ? (between(p.from, day.value) + 1) / p.days : undefined;
  return (
    <button type="button" class="limit" onClick={onClick}>
      <span class="between">
        <span class="row line grow">
          <Disc icon={c?.icon ?? 'dots'} hue={c?.hue} small />
          <span class="cut">{c?.name}</span>
        </span>
        <span class="label">
          <b class={`sum${l.state === 'over' ? ' over' : ' ink'}`}>{whole(Math.abs(l.left))}</b> {l.left < 0 ? 'over' : 'left'}
        </span>
      </span>
      <Meter used={l.used} state={l.state} {...(at === undefined ? {} : { today: at })} label={`${Math.round(l.used * 100)} percent of ${money(l.limit)}`} />
    </button>
  );
};
