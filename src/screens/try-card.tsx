import { month, showMonth } from '../data/try.ts';
import { useOwn } from '../device/local.ts';
import { Act, Pill } from '../kit/kit.tsx';
import { go } from '../router.tsx';

const MONTHS = [
  ['calm', 'On track'],
  ['careful', 'Slower'],
  ['over', 'Too fast'],
  ['payday', 'Payday'],
] as const;
/** Only in Try, on Today: says that the money is invented, and shows how the month colours the card. */
export const TryCard = () => (
  <section class="card try-card">
    <div class="between">
      <p class="label">Invented money. Try everything.</p>
      <Act short onClick={useOwn}>
        Start your own
      </Act>
    </div>
    <div class="shelf">
      {MONTHS.map(([m, name]) => (
        <Pill
          key={m}
          inCard
          on={month.value === m}
          onClick={async () => {
            await showMonth(m);
            scrollTo({ top: 0, behavior: 'smooth' });
            // The green silk is on the page of payday
            if (m === 'payday') go('/payday');
          }}
        >
          {name}
        </Pill>
      ))}
    </div>
  </section>
);
