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
}

const SmoothScrollCtx = createContext<SmoothScrollContextValue>({
  scrollToTop: () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const scrollToTop = useCallback(
    (immediate = false) => {
      if (lenis) {
        lenis.scrollTo(0, { immediate });
      } else if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' });
      }
    },
    [lenis],
  );

  return (
    <SmoothScrollCtx.Provider value={{ scrollToTop }}>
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
          scrollToTop: (immediate = false) => {
            window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'auto' });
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
