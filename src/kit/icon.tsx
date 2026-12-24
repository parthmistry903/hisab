import { createElement } from 'preact';
import { ICONS, type IconName } from './icons.ts';

/** Line icons, 24 units, 1.75 thick at every size. `label` only when no word stands beside it. */
export const Icon = ({ name, size = 22, label }: { name: string; size?: number; label?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width={(1.75 * 24) / size}
    stroke-linecap="round"
    stroke-linejoin="round"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
  >
    {(ICONS[name as IconName] ?? ICONS.dots).map(([tag, attrs], i) => createElement(tag, { ...attrs, key: i }))}
  </svg>
);
