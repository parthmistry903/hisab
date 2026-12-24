import { day } from '../device/clock.ts';
import { Disc, Meter } from '../kit/kit.tsx';
import { type Cat, type Goal, type Keyed, money, type Paise, perWeek, shortDay, whole } from '../money/index.ts';
import { go } from '../router.tsx';

const HUES: Cat['hue'][] = ['violet', 'teal', 'coral', 'green', 'blue', 'pink', 'amber', 'lime'];
/** A goal has no colour of its own, it follows its place. */
export const goalHue = (g: Goal): Cat['hue'] => HUES[(Math.max(1, g.order) - 1) % HUES.length] ?? 'violet';
export const GoalCard = ({ g, has }: { g: Keyed<Goal>; has: Paise }) => (
  <button type="button" class="card goal" onClick={() => go(`/goals/${g.key}`)}>
    <span class="between">
      <span class="line grow">
        <Disc icon={g.icon} hue={goalHue(g)} />
        <span class="grow goal-words">
          <span class="row cut">{g.name}</span>
          <span class="label cut">
            {has >= g.paise
              ? 'Reached'
              : g.by && g.by > day.value
                ? `${whole(perWeek(g.paise - has, day.value, g.by))} a week until ${shortDay(g.by, day.value)}`
                : `${money(g.paise - has)} to go`}
          </span>
        </span>
      </span>
      <span class="num percent">{Math.floor((has / g.paise) * 100)}%</span>
    </span>
    <Meter used={has / g.paise} label={`${money(has)} of ${money(g.paise)}`} />
    <span class="between label">
      <span>{money(has)}</span>
      <span>{money(g.paise)}</span>
    </span>
  </button>
);
