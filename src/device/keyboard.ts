/**
 * The keyboard of the iPhone lies over things at the bottom and tells nobody. `--keyboard` is its height,
 * so a sheet with a text field can stand on it.
 */
export const watchKeyboard = (): void => {
  const view = window.visualViewport;
  if (!view) return;
  const measure = (): void => {
    // Zooming in makes the view smaller too
    const high = view.scale > 1.05 ? 0 : Math.max(0, innerHeight - view.height - view.offsetTop);
    document.documentElement.style.setProperty('--keyboard', `${high > 60 ? Math.round(high) : 0}px`);
  };
  view.addEventListener('resize', measure);
  view.addEventListener('scroll', measure);
};
