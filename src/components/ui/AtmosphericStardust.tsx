import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

interface StardustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  phaseSpeed: number;
  color: string;
}

const DARK_COLORS = ['#9BB0FF', '#B79EFF', '#FFFFFF'] as const;
const LIGHT_COLORS = ['#435BFF', '#7965FF', '#64748B'] as const;
const MOTE_COUNT = 18;

/**
 * Subtle, GPU-friendly Apple Commercial stardust motes (capped to 18 particles,
 * HiDPI DPR-scaled up to 2x for crisp Retina rendering, paused on tab blur,
 * and skipped when `prefers-reduced-motion` or `lite` tier is active).
 */
export function AtmosphericStardust({
  isDark,
  lite = false,
}: {
  isDark: boolean;
  lite?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prefersReduced || lite) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = isDark ? DARK_COLORS : LIGHT_COLORS;
    const minAlpha = isDark ? 0.08 : 0.06;
    const maxAlpha = isDark ? 0.28 : 0.18;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let paused = document.hidden;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const motes: StardustMote[] = Array.from({ length: MOTE_COUNT }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.13,
      vy: -(0.13 + Math.random() * 0.17),
      radius: 0.9 + Math.random() * 1.15,
      baseAlpha: minAlpha + Math.random() * (maxAlpha - minAlpha),
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.008 + Math.random() * 0.011,
      color: palette[idx % palette.length],
    }));

    const handleVisibility = () => {
      paused = document.hidden;
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      if (paused) return;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        m.phase += m.phaseSpeed;

        if (m.y < -4) {
          m.y = height + 4;
          m.x = Math.random() * width;
        }
        if (m.x < -4) m.x = width + 4;
        if (m.x > width + 4) m.x = -4;

        const pulse = 0.65 + 0.35 * Math.sin(m.phase);
        ctx.globalAlpha = m.baseAlpha * pulse;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isDark, prefersReduced, lite]);

  if (prefersReduced || lite) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-[1]"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
