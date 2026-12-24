import { Icon } from '../kit/icon.tsx';
import { ICONS } from '../kit/icons.ts';
import { Sheet } from '../kit/sheet.tsx';

/** The pictures of things. What stands before `bowl` in the list belongs to the app itself, like arrows and a bin. */
const THINGS = Object.keys(ICONS).slice(Object.keys(ICONS).indexOf('bowl'));
const NAMES: Record<string, string> = {
  bowl: 'Food',
  route: 'Train',
  basket: 'Groceries',
  bag: 'Shopping bag',
  bolt: 'Electricity',
  pulse: 'Health',
  dots: 'Shapes',
  study: 'College',
  house: 'Key',
  paw: 'Pet',
  gem: 'Jewel',
};
/** All icons he can choose for a goal or a category. */
export const IconSheet = ({ value, onPick, onClose }: { value: string; onPick: (icon: string) => void; onClose: () => void }) => (
  <Sheet title="Which picture?" onClose={onClose}>
    <div class="icon-grid">
      {[...THINGS, 'cash', 'card', 'people', 'message', 'calendar', 'spark'].map((k) => (
        <button type="button" key={k} aria-label={NAMES[k] ?? k[0]?.toUpperCase() + k.slice(1)} aria-pressed={k === value} onClick={() => onPick(k)}>
          <Icon name={k} size={24} />
        </button>
      ))}
    </div>
  </Sheet>
);
/** The chosen picture as the value of a form row. */
export const Picture = ({ icon }: { icon: string }) => (
  <span class="row-icon">
    <Icon name={icon} size={22} />
  </span>
);
