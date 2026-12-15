import { useEffect, useState } from 'react';

export interface ViewportStatus {
  keyboardOpen: boolean;
  isLandscape: boolean;
  isOnline: boolean;
  viewportHeight: number;
}

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return type !== 'checkbox' && type !== 'radio' && type !== 'button' && type !== 'submit';
  }
  return el.isContentEditable;
}

export function useViewportKeyboard(): ViewportStatus {
  const [status, setStatus] = useState<ViewportStatus>(() => {
    if (typeof window === 'undefined') {
      return {
        keyboardOpen: false,
        isLandscape: false,
        isOnline: true,
        viewportHeight: 800,
      };
    }
    return {
      keyboardOpen: false,
      isLandscape: window.innerWidth > window.innerHeight && window.innerHeight < 560,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      viewportHeight: window.visualViewport?.height || window.innerHeight,
    };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const compute = () => {
      const vv = window.visualViewport;
      const vpHeight = vv ? vv.height : window.innerHeight;
      const heightDiff = window.innerHeight - vpHeight;
      const editableFocused = isEditableElement(document.activeElement);
      const isNarrowDevice = window.innerWidth < 900;
      const keyboardOpen =
        isNarrowDevice &&
        ((heightDiff > 130 && vpHeight < window.innerHeight * 0.85) ||
          (editableFocused && heightDiff > 80));

      const isLandscape = window.innerWidth > window.innerHeight && window.innerHeight < 560;
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

      setStatus((prev) => {
        if (
          prev.keyboardOpen === keyboardOpen &&
          prev.isLandscape === isLandscape &&
          prev.isOnline === isOnline &&
          Math.abs(prev.viewportHeight - vpHeight) < 4
        ) {
          return prev;
        }
        return {
          keyboardOpen,
          isLandscape,
          isOnline,
          viewportHeight: vpHeight,
        };
      });
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', compute);
    window.addEventListener('resize', compute);
    window.addEventListener('orientationchange', compute);
    window.addEventListener('focusin', compute);
    window.addEventListener('focusout', compute);
    window.addEventListener('online', compute);
    window.addEventListener('offline', compute);

    return () => {
      vv?.removeEventListener('resize', compute);
      window.removeEventListener('resize', compute);
      window.removeEventListener('orientationchange', compute);
      window.removeEventListener('focusin', compute);
      window.removeEventListener('focusout', compute);
      window.removeEventListener('online', compute);
      window.removeEventListener('offline', compute);
    };
  }, []);

  return status;
}
