import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useEffect, useRef} from 'react';

/**
 * Hides the context menu window via IPC.
 */
export const hideContextWindow = (): void => {
  contextMenuIpc.send.hideWindow();
};

/**
 * Sets focus to a specific HTML element with resilient retries
 * across window lifecycle, layout shifts, and WebContents activation.
 */
export function useFocus<T extends HTMLElement = HTMLButtonElement>() {
  const focusRef = useRef<T | null>(null);

  useEffect(() => {
    const focusElement = () => {
      const target = focusRef.current;
      if (!target) return;

      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement && active !== target) {
        return;
      }

      target.focus({preventScroll: true});
    };

    focusElement();

    const rafId = requestAnimationFrame(focusElement);
    const timer1 = setTimeout(focusElement, 30);
    const timer2 = setTimeout(focusElement, 80);
    const timer3 = setTimeout(focusElement, 150);

    window.addEventListener('focus', focusElement);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      window.removeEventListener('focus', focusElement);
    };
  }, []);

  return focusRef;
}
