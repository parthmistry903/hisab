import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

/** Comes from the bottom. Closes by dragging it down, by tapping outside, or with Escape. */
export const Sheet = ({ title, onClose, children, bare }: { title: string; onClose: () => void; children: ComponentChildren; bare?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [down, setDown] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current();
    };
    addEventListener('keydown', key);
    return () => {
      removeEventListener('keydown', key);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  const end = (): void => {
    if (start.current === null) return;
    start.current = null;
    if (down > 70) onClose();
    else setDown(0);
  };
  return (
    <div
      class="shade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={box}
        style={down ? { transform: `translateY(${down}px)`, animation: 'none' } : undefined}
      >
        <button
          type="button"
          class="handle"
          aria-label="Close"
          onClick={(e) => {
            if (e.detail === 0 || down === 0) onClose();
          }}
          onPointerDown={(e) => {
            start.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (start.current !== null) setDown(Math.max(0, e.clientY - start.current));
          }}
          onPointerUp={end}
          onPointerCancel={end}
        />
        {!bare && <h2 class="sheet-top head">{title}</h2>}
        {children}
      </div>
    </div>
  );
};
