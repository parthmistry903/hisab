import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calmMotion } from '../device/look.ts';
import { adding } from '../ui.ts';

const TIME = 320;
/** The add screen drops first, so he sees the number change. */
const WAIT = 170;

/** One place of a number. When its sign changes, the old one leaves and the new one comes from the side where the number goes. */
const Place = ({ sign, up }: { sign: string; up: boolean }) => {
  const [old, setOld] = useState<{ sign: string; id: number } | null>(null);
  const last = useRef(sign);
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (last.current === sign) return;
    const before = last.current;
    last.current = sign;
    if (calmMotion() || !box.current) return;
    const el = box.current;
    const wide = el.offsetWidth;
    // How wide the old sign was, so the places beside it move over softly
    const probe = el.cloneNode() as HTMLElement;
    probe.textContent = before;
    el.parentElement?.insertBefore(probe, el);
    const from = probe.offsetWidth;
    probe.remove();
    const timing = { duration: TIME, delay: adding.peek() ? WAIT : 0, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' } as const;
    el.animate([{ width: `${from}px` }, { width: `${wide}px` }], timing);
    el.firstElementChild?.animate(
      [
        { transform: `translateY(${up ? 70 : -70}%)`, opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      timing,
    );
    setOld((o) => ({ sign: before, id: (o?.id ?? 0) + 1 }));
  }, [sign]);
  return (
    <span class="place-of" ref={box}>
      <span>{sign}</span>
      {old && <Leaving key={old.id} sign={old.sign} up={up} onGone={() => setOld(null)} />}
    </span>
  );
};
const Leaving = ({ sign, up, onGone }: { sign: string; up: boolean; onGone: () => void }) => {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const move = el.current?.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translateY(${up ? -70 : 70}%)`, opacity: 0 },
      ],
      {
        duration: TIME,
        delay: adding.peek() ? WAIT : 0,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'both',
      },
    );
    move?.finished.then(onGone, () => {});
    return () => move?.cancel();
  }, []);
  return (
    <span class="leaving-sign" ref={el}>
      {sign}
    </span>
  );
};
/** A number whose changed digits roll while the others stand still. For screen readers it is one text. `value` says in which direction it goes. */
export const Roll = ({ text, value, class: c }: { text: string; value: number; class: string }) => {
  const last = useRef(value);
  const up = value > last.current;
  useLayoutEffect(() => {
    last.current = value;
  }, [value]);
  const signs = [...text];
  return (
    <span class={`roll ${c}`} role="img" aria-label={text}>
      {signs.map((s, i) => (
        // The ₹ always stands still. The rest is counted from the right, so ₹1,000 and ₹999 have the same last places
        <Place key={i ? signs.length - i : 'first'} sign={s} up={up} />
      ))}
    </span>
  );
};
