import { computed, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';

/** The address without the host. Every screen has one, so a reload opens the same screen. */
export const path = signal(typeof location === 'undefined' ? '/' : location.pathname);
export const parts = computed(() => path.value.split('/').filter(Boolean));

export const go = (to: string, replace = false): void => {
  if (to === path.value) return;
  history[replace ? 'replaceState' : 'pushState']({ inside: true }, '', to);
  path.value = to;
  scrollTo(0, 0);
};
/** One step back. A screen that was opened directly goes to `home` instead. */
export const back = (home = '/'): void => {
  if ((history.state as { inside?: boolean } | null)?.inside) history.back();
  else go(home, true);
};
export const startRouter = (): void => {
  addEventListener('popstate', () => {
    path.value = location.pathname;
  });
};
export const Link = ({ to, children, current, class: c, replace }: { to: string; children: ComponentChildren; current?: boolean; class?: string; replace?: boolean }) => (
  <a
    href={to}
    class={c}
    aria-current={current ? 'page' : undefined}
    onClick={(e) => {
      e.preventDefault();
      go(to, replace);
    }}
  >
    {children}
  </a>
);
