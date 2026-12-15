import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import gsap from 'gsap';
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import { ChevronDown, X } from 'lucide-react';
import type { FragmentPricePoint } from '../../bot/types';
import {
  BorderBeam,
  BlurReveal,
  ControlCenterTile,
  LiquidAmbientCanvas,
  LiquidGlassFilterDefs,
  MagneticActionButton,
  PrefixedGlassInput,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  useGlassPerformanceTier,
} from '../ui/motionPrimitives';
import { triggerTelegramHaptic } from './telegramSdk';

export {
  BlurReveal,
  BorderBeam,
  ControlCenterTile,
  LiquidAmbientCanvas,
  LiquidGlassFilterDefs,
  MagneticActionButton,
  PrefixedGlassInput,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  triggerTelegramHaptic,
  useGlassPerformanceTier,
};

export const IOS_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const IOS_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const SOFT_SPRING = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 28,
};

export function CinematicCard({
  isDark,
  children,
  className = '',
  glow = false,
  beam = false,
  interactive = false,
}: {
  isDark: boolean;
  children: ReactNode;
  className?: string;
  glow?: boolean;
  beam?: boolean;
  interactive?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const baseCls = isDark ? 'ios-card-dark' : 'ios-card-light';

  return (
    <motion.div
      whileTap={interactive && !prefersReduced ? { scale: 0.985 } : undefined}
      transition={IOS_SPRING}
      className="relative"
    >
      <SpotlightSurface
        spotlightColor={
          isDark ? 'rgba(130, 150, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
        }
        className={`${baseCls} ${className}`}
        backdropSlot={
          <>
            {beam && (
              <BorderBeam
                colorFrom={isDark ? '#7086FF' : '#435BFF'}
                colorTo={isDark ? '#A58DFF' : '#8D7BFF'}
                duration={12}
              />
            )}
            {glow && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full ${
                  isDark
                    ? 'opacity-40 bg-[radial-gradient(ellipse_at_center,_rgba(83,109,255,0.45)_0%,_rgba(121,101,255,0.22)_45%,_transparent_72%)]'
                    : 'opacity-30 bg-[radial-gradient(ellipse_at_center,_rgba(83,109,255,0.28)_0%,_rgba(121,101,255,0.14)_45%,_transparent_72%)]'
                }`}
              />
            )}
          </>
        }
      >
        {children}
      </SpotlightSurface>
    </motion.div>
  );
}

/**
 * Circular Liquid Glass + Titanium Access Gauge driven strictly by real
 * remainingDays / trialSearchesLeft state.
 */
export function LiquidAccessRing({
  isDark,
  valueLabel,
  caption,
  progress,
  accentHex = '#536DFF',
  onClick,
}: {
  isDark: boolean;
  valueLabel: string;
  caption: string;
  progress: number;
  accentHex?: string;
  onClick?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0.06, Math.min(1, progress));
  const size = 104;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`ios-btn relative w-full aspect-square rounded-[20px] p-1.5 sm:p-2 flex flex-col items-center justify-center shrink-0 transition-transform hover:scale-[1.02] ${
        isDark ? 'lg-titanium-dark' : 'lg-titanium-light'
      }`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 block w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lg-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accentHex} />
            <stop offset="100%" stopColor="#9D8BFF" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isDark ? 'rgba(255,255,255,0.10)' : 'rgba(17,17,19,0.08)'}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#lg-ring-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={prefersReduced ? { strokeDashoffset: dashOffset } : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.75, ease: IOS_EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-1.5 text-center pointer-events-none">
        <span className="ios-title text-xs sm:text-sm font-bold leading-none tabular-nums truncate max-w-[74px]">
          {valueLabel}
        </span>
        <span
          className={`text-[9px] sm:text-[10px] font-medium mt-0.5 sm:mt-1 leading-tight truncate max-w-[74px] ${
            isDark ? 'text-white/60' : 'text-black/60'
          }`}
        >
          {caption}
        </span>
      </div>
    </button>
  );
}

export function ExpandableSection({
  title,
  summary,
  isDark,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  isDark: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const prefersReduced = useReducedMotion();

  return (
    <div
      className={`rounded-[24px] transition-colors ${
        isDark ? 'lg-glass-dark' : 'lg-glass-light'
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          triggerTelegramHaptic('light');
          setOpen((v) => !v);
        }}
        className="w-full min-h-[54px] px-4 py-3.5 flex items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <div className="ios-title text-sm font-semibold truncate">{title}</div>
          {summary && (
            <div
              className={`text-xs mt-0.5 truncate ${
                isDark ? 'text-white/62' : 'text-black/60'
              }`}
            >
              {summary}
            </div>
          )}
        </div>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.24, ease: IOS_EASE }}
          className={`shrink-0 w-9 h-9 rounded-full inline-flex items-center justify-center border ${
            isDark
              ? 'bg-white/[0.08] border-white/[0.14] text-white/85'
              : 'bg-black/[0.05] border-black/[0.08] text-black/75'
          }`}
        >
          <ChevronDown className="w-4 h-4" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={prefersReduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: IOS_EASE }}
            className="overflow-hidden"
          >
            <div
              className={`px-4 pb-4 pt-2 border-t ${
                isDark ? 'border-white/[0.10]' : 'border-black/[0.07]'
              }`}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }

    const startVal = display;
    const diff = value - startVal;
    if (diff === 0) return;

    const duration = 380;
    const start = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

/**
 * Content-shaped Liquid Glass skeleton loader (prevents layout shifts during initial load or search scans).
 */
export function LiquidSkeleton({
  isDark,
  rows = 3,
  variant = 'cards',
}: {
  isDark: boolean;
  rows?: number;
  variant?: 'cards' | 'hero' | 'list';
}) {
  const blockCls = isDark
    ? 'bg-white/12 ios-shimmer'
    : 'bg-black/[0.08] ios-shimmer';
  const cardCls = isDark ? 'ios-card-dark' : 'ios-card-light';

  if (variant === 'hero') {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
        <div className={`p-5 sm:p-7 ${cardCls} grid grid-cols-1 lg:grid-cols-12 gap-5 items-center`}>
          <div className="lg:col-span-6 space-y-3.5">
            <div className={`h-3.5 w-32 rounded-full ${blockCls}`} />
            <div className={`h-11 w-48 rounded-[14px] ${blockCls}`} />
            <div className={`h-3.5 w-56 rounded-full ${blockCls}`} />
            <div className="flex gap-2.5 pt-2">
              <div className={`h-12 flex-1 rounded-[16px] ${blockCls}`} />
              <div className={`h-12 w-28 rounded-[16px] ${blockCls}`} />
            </div>
          </div>
          <div className={`lg:col-span-6 p-3.5 sm:p-4 rounded-[20px] flex flex-col gap-3.5 ${isDark ? 'lg-titanium-dark' : 'lg-titanium-light'}`}>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full">
              <div className={`w-full aspect-square rounded-[20px] ${blockCls}`} />
              <div className={`w-full aspect-square rounded-[20px] ${blockCls}`} />
              <div className={`w-full aspect-square rounded-[20px] ${blockCls}`} />
            </div>
            <div className="w-full space-y-2.5">
              <div className={`h-4 w-full rounded-full ${blockCls}`} />
              <div className={`h-4 w-5/6 rounded-full ${blockCls}`} />
              <div className={`h-4 w-2/3 rounded-full ${blockCls}`} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className={`p-4 min-h-[82px] ${cardCls} flex items-center justify-between gap-3`}>
              <div className="space-y-2 flex-1">
                <div className={`h-3 w-20 rounded-full ${blockCls}`} />
                <div className={`h-4 w-28 rounded-full ${blockCls}`} />
                <div className={`h-3 w-16 rounded-full ${blockCls}`} />
              </div>
              <div className={`w-10 h-10 rounded-[14px] shrink-0 ${blockCls}`} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`p-4 space-y-3 ${cardCls}`}>
          <div className="flex items-center justify-between gap-3">
            <div className={`h-4 w-28 rounded-full ${blockCls}`} />
            <div className={`h-5 w-16 rounded-full ${blockCls}`} />
          </div>
          <div className={`h-3 w-3/4 rounded-full ${blockCls}`} />
          {variant !== 'list' && (
            <div className="flex gap-2">
              <div className={`h-11 flex-1 rounded-[14px] ${blockCls}`} />
              <div className={`h-11 w-24 rounded-[14px] ${blockCls}`} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Accessible Radix Dialog-backed Bottom Sheet with Motion drag-to-dismiss spring.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  isDark,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  isDark: boolean;
  children: ReactNode;
}) {
  const dragControls = useDragControls();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (open) {
      triggerTelegramHaptic('light');
    }
  }, [open]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      triggerTelegramHaptic('light');
      onClose();
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
              <Dialog.Overlay asChild forceMount>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.20, ease: IOS_EASE }}
                  className="fixed inset-0 bg-black/58 backdrop-blur-md"
                />
              </Dialog.Overlay>

              <Dialog.Content asChild forceMount>
                <motion.div
                  drag={prefersReduced ? false : 'y'}
                  dragControls={dragControls}
                  dragListener={false}
                  dragConstraints={{ top: 0 }}
                  dragElastic={{ top: 0, bottom: 0.35 }}
                  onDragEnd={handleDragEnd}
                  initial={
                    prefersReduced ? { opacity: 0 } : { y: '100%', opacity: 0.9 }
                  }
                  animate={prefersReduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={
                    prefersReduced ? { opacity: 0 } : { y: '100%', opacity: 0.9 }
                  }
                  transition={{ duration: 0.32, ease: IOS_EASE }}
                  className={`relative z-10 w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-[30px] sm:rounded-[30px] shadow-[0_28px_80px_rgba(0,0,0,0.62)] border overflow-hidden focus:outline-none ${
                    isDark
                      ? 'bg-[#121420]/86 text-white border-white/[0.18] backdrop-blur-[32px] saturate-[195%]'
                      : 'bg-white/90 text-[#111113] border-white/90 backdrop-blur-[32px] saturate-[190%]'
                  }`}
                >
                  {/* Optical upper specular arc */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent opacity-80"
                  />
                  {/* Drag handle + header */}
                  <div
                    onPointerDown={(e) => dragControls.start(e)}
                    className="px-5 pt-3 pb-3 cursor-grab active:cursor-grabbing select-none shrink-0"
                  >
                    <div className="w-10 h-1 rounded-full mx-auto mb-3 bg-current opacity-20" />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Dialog.Title className="ios-title text-lg font-bold tracking-tight truncate">
                          {title}
                        </Dialog.Title>
                        {subtitle ? (
                          <Dialog.Description
                            className={`text-xs mt-0.5 ${
                              isDark ? 'text-white/62' : 'text-black/60'
                            }`}
                          >
                            {subtitle}
                          </Dialog.Description>
                        ) : (
                          <Dialog.Description className="sr-only">
                            {title}
                          </Dialog.Description>
                        )}
                      </div>
                      <Dialog.Close asChild>
                        <button
                          type="button"
                          onClick={() => triggerTelegramHaptic('light')}
                          aria-label="Close"
                          className={`ios-btn shrink-0 w-11 h-11 -mr-1 -mt-1 inline-flex items-center justify-center rounded-full border ${
                            isDark
                              ? 'bg-white/[0.14] text-white/90 border-white/[0.18] hover:bg-white/[0.22]'
                              : 'bg-black/[0.08] text-[#111113] border-black/[0.10] hover:bg-black/[0.14]'
                          }`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </Dialog.Close>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-8">
                    {children}
                  </div>
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export function FragmentSparkline({
  history,
  isDark,
  dropPercent = 0,
}: {
  history: FragmentPricePoint[];
  isDark: boolean;
  dropPercent?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (!history || history.length === 0) return null;

  const width = 100;
  const height = 40;
  const padX = 2;
  const padY = 5;
  const prices = history.map((p) => p.priceTon);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = Math.max(1, max - min);

  const points =
    prices.length === 1
      ? [
          { x: padX, y: height / 2 },
          { x: width - padX, y: height / 2 },
        ]
      : prices.map((val, idx) => ({
          x: padX + (idx / (prices.length - 1)) * (width - padX * 2),
          y: padY + (1 - (val - min) / range) * (height - padY * 2),
        }));

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${height} L ${points[0].x.toFixed(2)} ${height} Z`;
  const stroke = dropPercent > 0 ? '#30D158' : isDark ? '#7086FF' : '#4056E8';
  const last = points[points.length - 1];
  const gradId = `grad-${dropPercent > 0 ? 'drop' : 'std'}-${isDark ? 'd' : 'l'}`;
  const dotTopPct = ((last.y / height) * 100).toFixed(1);

  return (
    <div className="relative w-full h-11" aria-hidden="true">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible block"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.30" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <motion.path
          d={areaPath}
          fill={`url(#${gradId})`}
          initial={prefersReduced ? undefined : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, ease: IOS_EASE }}
        />
        <motion.path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={prefersReduced ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: IOS_EASE }}
        />
      </svg>
      <span
        className="absolute right-0 w-2 h-2 rounded-full -translate-y-1/2 shadow-sm"
        style={{ top: `${dotTopPct}%`, backgroundColor: stroke }}
      />
    </div>
  );
}

/**
 * Powered by `gsap`:
 * Choreographs Keynote Hero elements (`[data-keynote-step]`) on mount with
 * precision Apple easing (`power3.out`), auto-skipping via `gsap.matchMedia()`
 * when `prefers-reduced-motion: reduce` is active.
 */
export function useKeynoteHeroTimeline(containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const targets = el.querySelectorAll('[data-keynote-step]');
        if (!targets.length) return;
        gsap.fromTo(
          targets,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.40,
            stagger: 0.055,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      }, el);
      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [containerRef]);
}
