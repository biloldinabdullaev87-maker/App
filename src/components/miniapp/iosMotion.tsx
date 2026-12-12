import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { FragmentPricePoint } from '../../bot/types';

export const IOS_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const IOS_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};

export function triggerTelegramHaptic(
  kind: 'light' | 'medium' | 'success' = 'light',
): void {
  try {
    const haptic = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            HapticFeedback?: {
              impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
              notificationOccurred?: (type: 'success' | 'warning' | 'error') => void;
            };
          };
        };
      }
    )?.Telegram?.WebApp?.HapticFeedback;
    if (!haptic) return;
    if (kind === 'success') {
      haptic.notificationOccurred?.('success');
    } else {
      haptic.impactOccurred?.(kind);
    }
  } catch {
    // ignore outside Telegram
  }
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

    const duration = 480;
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

export function LiquidSkeleton({
  isDark,
  rows = 3,
}: {
  isDark: boolean;
  rows?: number;
}) {
  const blockCls = isDark
    ? 'bg-white/10 ios-shimmer'
    : 'bg-slate-900/8 ios-shimmer';

  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`p-4 space-y-3 ${isDark ? 'ios-card-dark' : 'ios-card-light'}`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className={`h-4 w-28 rounded-full ${blockCls}`} />
            <div className={`h-5 w-16 rounded-full ${blockCls}`} />
          </div>
          <div className={`h-3 w-3/4 rounded-full ${blockCls}`} />
          <div className="flex gap-2">
            <div className={`h-9 flex-1 rounded-[14px] ${blockCls}`} />
            <div className={`h-9 w-24 rounded-[14px] ${blockCls}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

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
  useEffect(() => {
    if (!open) return;
    triggerTelegramHaptic('light');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: IOS_EASE }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.8 }}
            transition={{ duration: 0.36, ease: IOS_EASE }}
            className={`relative z-10 w-full max-w-lg max-h-[86dvh] overflow-y-auto no-scrollbar rounded-t-[32px] sm:rounded-[32px] p-5 pb-8 shadow-2xl border ${
              isDark
                ? 'bg-[#131318]/82 text-white border-white/[0.14] backdrop-blur-[36px] saturate-[190%]'
                : 'bg-white/85 text-slate-900 border-black/[0.08] backdrop-blur-[36px] saturate-[190%]'
            }`}
          >
            <div className="w-10 h-1 rounded-full mx-auto mb-4 bg-current opacity-20" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="ios-title text-lg font-bold tracking-tight truncate">
                  {title}
                </h3>
                {subtitle && (
                  <p
                    className={`text-xs mt-0.5 ${
                      isDark ? 'text-white/60' : 'text-slate-500'
                    }`}
                  >
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerTelegramHaptic('light');
                  onClose();
                }}
                aria-label="Close"
                className={`ios-btn shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border ${
                  isDark
                    ? 'bg-white/[0.12] text-white/90 border-white/[0.14] hover:bg-white/[0.18]'
                    : 'bg-black/[0.06] text-slate-800 border-black/[0.08] hover:bg-black/[0.12]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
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
  if (!history || history.length === 0) return null;

  const width = 180;
  const height = 44;
  const pad = 4;
  const prices = history.map((p) => p.priceTon);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = Math.max(1, max - min);

  const points =
    prices.length === 1
      ? [
          { x: pad, y: height / 2 },
          { x: width - pad, y: height / 2 },
        ]
      : prices.map((val, idx) => ({
          x: pad + (idx / (prices.length - 1)) * (width - pad * 2),
          y: pad + (1 - (val - min) / range) * (height - pad * 2),
        }));

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`;
  const stroke = dropPercent > 0 ? '#30D158' : isDark ? '#0A84FF' : '#007AFF';
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-11 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`grad-${dropPercent > 0 ? 'drop' : 'std'}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#grad-${dropPercent > 0 ? 'drop' : 'std'})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="3.4" fill={stroke} />
    </svg>
  );
}
