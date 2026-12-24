import { signal } from '@preact/signals';

interface Note {
  text: string;
  undo?: () => void;
}
const note = signal<Note | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Says what happened. Six seconds with a way back, three without. */
export const say = (text: string, undo?: () => void): void => {
  clearTimeout(timer);
  note.value = { text, ...(undo ? { undo } : {}) };
  timer = setTimeout(
    () => {
      note.value = null;
    },
    undo ? 6_000 : 3_000,
  );
};
export const Toast = () => {
  const n = note.value;
  return (
    <div role="status">
      {n && (
        <div class="toast" key={n.text}>
          <span class="cut">{n.text}</span>
          {n.undo && (
            <button
              type="button"
              onClick={() => {
                n.undo?.();
                note.value = null;
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};
