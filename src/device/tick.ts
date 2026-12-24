/**
 * A small tick in the hand. The iPhone has no vibration for websites, but a real switch gives one when it is tapped.
 * So a switch that nobody sees is tapped too. Where that does not work, nothing happens.
 */
let label: HTMLLabelElement | null = null;
export const tick = (): void => {
  try {
    if (!label) {
      label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      label.appendChild(input);
      document.head.appendChild(label);
    }
    label.click();
  } catch {
    label = null;
  }
};
