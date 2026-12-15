import { useCallback, useMemo } from 'react';
import {
  Particles,
  ParticlesProvider,
  useParticlesProvider,
} from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';
import type { Engine, ISourceOptions } from '@tsparticles/engine';
import { useReducedMotion } from 'motion/react';

function StardustCanvas({ isDark }: { isDark: boolean }) {
  const { loaded } = useParticlesProvider();

  const options: ISourceOptions = useMemo(
    () => ({
      fullScreen: { enable: false },
      fpsLimit: 60,
      detectRetina: false,
      pauseOnBlur: true,
      pauseOnOutsideViewport: true,
      particles: {
        number: {
          value: 20,
          density: { enable: true, width: 1200, height: 800 },
        },
        color: {
          value: isDark
            ? ['#9BB0FF', '#B79EFF', '#FFFFFF']
            : ['#435BFF', '#7965FF', '#64748B'],
        },
        opacity: {
          value: isDark ? { min: 0.08, max: 0.28 } : { min: 0.06, max: 0.18 },
          animation: {
            enable: true,
            speed: 0.35,
            sync: false,
          },
        },
        size: {
          value: { min: 0.9, max: 2.1 },
        },
        move: {
          enable: true,
          speed: 0.24,
          direction: 'top',
          random: true,
          straight: false,
          outModes: { default: 'out' },
        },
      },
      interactivity: {
        events: {
          onHover: { enable: false },
          onClick: { enable: false },
        },
      },
    }),
    [isDark],
  );

  if (!loaded) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-[1]"
    >
      <Particles
        id={`lg-stardust-${isDark ? 'dark' : 'light'}`}
        className="w-full h-full"
        options={options}
      />
    </div>
  );
}

/**
 * Powered by `@tsparticles/react` + `@tsparticles/slim`:
 * Subtle, GPU-friendly Apple Commercial stardust motes (capped to 20 particles,
 * paused on tab blur, skipped when `prefers-reduced-motion` is enabled).
 */
export function AtmosphericStardust({ isDark }: { isDark: boolean }) {
  const prefersReduced = useReducedMotion();

  const initParticles = useCallback(async (engine: Engine) => {
    await loadSlim(engine);
  }, []);

  if (prefersReduced) return null;

  return (
    <ParticlesProvider init={initParticles}>
      <StardustCanvas isDark={isDark} />
    </ParticlesProvider>
  );
}
