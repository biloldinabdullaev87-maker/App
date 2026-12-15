import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { ReactLenis, useLenis } from 'lenis/react';
import type Lenis from 'lenis';

interface SmoothScrollContextValue {
  scrollToTop: (immediate?: boolean) => void;
  getScrollY: () => number;
  scrollToY: (y: number, immediate?: boolean) => void;
}

const SmoothScrollCtx = createContext<SmoothScrollContextValue>({
  scrollToTop: () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },
  getScrollY: () => (typeof window !== 'undefined' ? window.scrollY : 0),
  scrollToY: (y: number, immediate = true) => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: Math.max(0, y), behavior: immediate ? 'auto' : 'smooth' });
    }
  },
});

export function useSmoothScroll() {
  return useContext(SmoothScrollCtx);
}

function LenisController({
  locked,
  children,
}: {
  locked: boolean;
  children: ReactNode;
}) {
  const lenis = useLenis() as Lenis | undefined;

  useEffect(() => {
    if (!lenis) return;
    if (locked) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [lenis, locked]);

  const getScrollY = useCallback(() => {
    if (lenis && typeof lenis.scroll === 'number') {
      return lenis.scroll;
    }
    return typeof window !== 'undefined' ? window.scrollY : 0;
  }, [lenis]);

  const scrollToY = useCallback(
    (y: number, immediate = true) => {
      const target = Math.max(0, Math.round(y));
      if (lenis) {
        lenis.scrollTo(target, { immediate });
      } else if (typeof window !== 'undefined') {
        window.scrollTo({ top: target, behavior: immediate ? 'auto' : 'smooth' });
      }
    },
    [lenis],
  );

  const scrollToTop = useCallback(
    (immediate = false) => {
      scrollToY(0, immediate);
    },
    [scrollToY],
  );

  return (
    <SmoothScrollCtx.Provider value={{ scrollToTop, getScrollY, scrollToY }}>
      {children}
    </SmoothScrollCtx.Provider>
  );
}

/**
 * Powered by `lenis` (`lenis/react`):
 * Smooth desktop/browser wheel inertia while keeping native touch scroll untouched
 * (`syncTouch: false`) for Telegram iOS/Android WebViews and respecting
 * `prefers-reduced-motion`.
 */
export function SmoothScrollProvider({
  children,
  locked = false,
}: {
  children: ReactNode;
  locked?: boolean;
}) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  if (reducedMotion) {
    return (
      <SmoothScrollCtx.Provider
        value={{
          scrollToTop: () => {
            window.scrollTo({ top: 0, behavior: 'auto' });
          },
          getScrollY: () => window.scrollY,
          scrollToY: (y: number) => {
            window.scrollTo({ top: Math.max(0, Math.round(y)), behavior: 'auto' });
          },
        }}
      >
        {children}
      </SmoothScrollCtx.Provider>
    );
  }

  return (
    <ReactLenis
      root
      options={{
        lerp: 0.085,
        duration: 1.05,
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 0.92,
      }}
    >
      <LenisController locked={locked}>{children}</LenisController>
    </ReactLenis>
  );
}
