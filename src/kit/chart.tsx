/** The few things all charts share. They get their numbers ready from `src/money/`, and only draw. */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** A finger that moved less than this has tapped, not dragged. */
const STILL = 8;
/**
 * The mark under a finger or the mouse. `find` turns the distance from the left edge into the number of a mark.
 * The page can still be scrolled with the thumb on the drawing, if its CSS says `touch-action: pan-y`.
 */
export const useHold = (find: (x: number) => number, onTap?: (i: number) => void) => {
  const [at, setAt] = useState<number | null>(null);
  const down = useRef<{ x: number; moved: boolean } | null>(null);
  const under = (e: PointerEvent): number => find(e.clientX - (e.currentTarget as Element).getBoundingClientRect().left);
  const end = (): void => {
    down.current = null;
    setAt(null);
  };
  return {
    at,
    hold: {
      onPointerDown: (e: PointerEvent): void => {
        down.current = { x: e.clientX, moved: false };
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        setAt(under(e));
      },
      onPointerMove: (e: PointerEvent): void => {
        if (!down.current) {
          if (e.pointerType === 'mouse') setAt(under(e));
          return;
        }
        if (Math.abs(e.clientX - down.current.x) > STILL) down.current.moved = true;
        setAt(under(e));
      },
      onPointerUp: (e: PointerEvent): void => {
        const tapped = down.current && !down.current.moved;
        const i = under(e);
        end();
        if (tapped) onTap?.(i);
      },
      onPointerCancel: end,
      onPointerLeave: (e: PointerEvent): void => {
        if (e.pointerType === 'mouse' && !down.current) setAt(null);
      },
    },
  };
};
const seen = new Set<string>();
/** A chart draws itself when it comes on the screen for the first time since the app was opened. Give `ref` to its card. */
export const useDraw = (name: string) => {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || seen.has(name) || !('IntersectionObserver' in window)) return;
    el.dataset.draw = 'wait';
    const look = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        seen.add(name);
        el.dataset.draw = 'now';
        look.disconnect();
      },
      { threshold: 0.35 },
    );
    look.observe(el);
    return () => look.disconnect();
  }, [name]);
  return ref;
};
/** A line through points. */
export const pathOf = (points: readonly (readonly [x: number, y: number])[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
/** A column with a round end, standing on `base`. It can also hang below it. */
export const columnOf = (x: number, wide: number, base: number, end: number): string => {
  const r = Math.min(4, Math.abs(base - end), wide / 2);
  const s = end <= base ? 1 : -1;
  return `M${x} ${base}V${end + s * r}q0 ${-s * r} ${r} ${-s * r}h${wide - 2 * r}q${r} 0 ${r} ${s * r}V${base}Z`;
};

/** The exact numbers behind a chart, as a real table. Closed until he wants it. */
export const AsList = ({ name, head, rows }: { name: string; head: readonly string[]; rows: readonly (readonly [string, ...ComponentChildren[]])[] }) => {
  const [open, setOpen] = useState(false);
  return (
    <div class="as-list">
      <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} ${name} as list`} onClick={() => setOpen(!open)}>
        {open ? 'Hide list' : 'Show as list'}
      </button>
      {open && (
        <table>
          <caption class="sr">{name}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([first, ...rest]) => (
              <tr key={first}>
                <th scope="row">{first}</th>
                {rest.map((c, i) => (
                  <td key={head[i + 1]}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
