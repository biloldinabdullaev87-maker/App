import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { AtmosphericStardust } from './AtmosphericStardust';

export const MP_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const MP_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 30,
  mass: 0.85,
};

/**
 * Global SVG optical displacement filter for Liquid Glass edge highlights.
 * Mounted once at viewport root (0x0 hidden SVG); applied exclusively to
 * non-text perimeter refraction layers so typography stays sharp.
 */
export function LiquidGlassFilterDefs() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="pointer-events-none fixed opacity-0 w-0 h-0 overflow-hidden"
    >
      <defs>
        <filter
          id="lg-refract-lens"
          x="-5%"
          y="-5%"
          width="110%"
          height="110%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.018"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2" result="softNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softNoise"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Apple Commercial studio ambient lighting field with scroll-linked parallax
 * and subtle 60fps @tsparticles stardust motes behind Liquid Glass layers.
 */
export function LiquidAmbientCanvas({ isDark }: { isDark: boolean }) {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();
  const topDrift = useTransform(scrollY, [0, 900], [0, -56]);
  const midDrift = useTransform(scrollY, [0, 900], [0, 42]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* Deep Apple Studio Aurora Field */}
      <motion.div
        style={prefersReduced ? undefined : { y: topDrift }}
        className="absolute -top-36 left-1/2 -translate-x-1/2 w-[920px] max-w-[140vw] h-[420px]"
      >
        <div
          className={`w-full h-full rounded-full blur-[96px] lg-aurora-drift ${
            isDark
              ? 'opacity-72 bg-[radial-gradient(ellipse_at_42%_45%,_rgba(67,91,255,0.46),_rgba(121,101,255,0.28)_44%,_rgba(32,164,243,0.12)_72%,_transparent_84%)]'
              : 'opacity-75 bg-[radial-gradient(ellipse_at_42%_45%,_rgba(83,109,255,0.28),_rgba(121,101,255,0.18)_46%,_rgba(56,189,248,0.16)_72%,_transparent_86%)]'
          }`}
        />
      </motion.div>

      {/* Side Optical Refraction Wash */}
      <motion.div
        style={prefersReduced ? undefined : { y: midDrift }}
        className="absolute top-[30%] -right-28 w-[440px] h-[440px]"
      >
        <div
          className={`w-full h-full rounded-full blur-[110px] ${
            isDark
              ? 'opacity-42 bg-[radial-gradient(circle_at_center,_rgba(91,46,255,0.34),_rgba(48,209,88,0.12)_55%,_transparent_75%)]'
              : 'opacity-50 bg-[radial-gradient(circle_at_center,_rgba(121,101,255,0.18),_rgba(16,185,129,0.10)_55%,_transparent_75%)]'
          }`}
        />
      </motion.div>

      {/* Bottom Dock Refraction Base */}
      <div
        className={`absolute -bottom-32 left-1/2 -translate-x-1/2 w-[720px] max-w-[125vw] h-[280px] rounded-full blur-[115px] ${
          isDark
            ? 'opacity-45 bg-[radial-gradient(ellipse_at_center,_rgba(67,91,255,0.38),_rgba(121,101,255,0.20)_52%,_transparent_78%)]'
            : 'opacity-40 bg-[radial-gradient(ellipse_at_center,_rgba(67,91,255,0.20),_rgba(121,101,255,0.12)_52%,_transparent_78%)]'
        }`}
      />

      {/* Subtle atmospheric stardust particles (tsParticles slim, 20 motes) */}
      <AtmosphericStardust isDark={isDark} />
    </div>
  );
}

/**
 * Adapted from motion-primitives `spotlight-card.tsx` & `glow-card.tsx`:
 * Renders GPU-composited radial spotlight tracking + crisp Liquid Glass
 * diagonal specular highlight rim.
 */
export function SpotlightSurface({
  children,
  className = '',
  spotlightColor,
  borderGlow = true,
  radius = 380,
  backdropSlot,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  spotlightColor?: string;
  borderGlow?: boolean;
  radius?: number;
  backdropSlot?: ReactNode;
  onClick?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const mouseX = useMotionValue(-999);
  const mouseY = useMotionValue(-999);
  const [hovered, setHovered] = useState(false);

  const glowBg = useMotionTemplate`radial-gradient(${radius}px circle at ${mouseX}px ${mouseY}px, ${
    spotlightColor || 'rgba(120, 142, 255, 0.16)'
  }, transparent 75%)`;

  const borderBg = useMotionTemplate`radial-gradient(${Math.round(radius * 0.7)}px circle at ${mouseX}px ${mouseY}px, ${
    spotlightColor || 'rgba(175, 190, 255, 0.55)'
  }, transparent 72%)`;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => !prefersReduced && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
      className={`group relative overflow-hidden ${className}`}
    >
      {/* Subtle optical upper edge refraction arc */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent opacity-65"
      />
      {backdropSlot}
      {!prefersReduced && (
        <>
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-px rounded-[inherit] transition-opacity duration-300"
            style={{
              opacity: hovered ? 1 : 0,
              background: glowBg,
            }}
          />
          {borderGlow && (
            <motion.div
              aria-hidden="true"
              className="mp-border-mask pointer-events-none absolute inset-0 rounded-[inherit] p-[1px] transition-opacity duration-300"
              style={{
                opacity: hovered ? 0.9 : 0,
                background: borderBg,
              }}
            />
          )}
        </>
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Adapted from motion-primitives `border-beam.tsx`:
 * Rotating luminous border rim masked strictly to a 1px perimeter ring.
 */
export function BorderBeam({
  colorFrom = '#536DFF',
  colorTo = '#7965FF',
  duration = 11,
  className = '',
}: {
  colorFrom?: string;
  colorTo?: string;
  duration?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className={`mp-border-mask pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden p-[1px] ${className}`}
    >
      <div
        className="mp-border-beam-spinner absolute left-1/2 top-1/2 w-[190%] aspect-square opacity-85"
        style={{
          animationDuration: `${duration}s`,
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 250deg, ${colorFrom} 302deg, ${colorTo} 336deg, transparent 360deg)`,
        }}
      />
    </div>
  );
}

/**
 * Adapted from motion-primitives `text-reveal.tsx` & `morphing-text.tsx`:
 * Soft Apple blur-to-sharp entrance for hero titles and numeric statements.
 */
export function BlurReveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, delay, ease: MP_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Adapted from motion-primitives `magnetic-button.tsx`:
 * Subtle spring-physics cursor attraction on desktop hover + crisp tap press.
 */
export function MagneticActionButton({
  children,
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  strength = 0.16,
  sheen = false,
  ariaLabel,
  title,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  strength?: number;
  sheen?: boolean;
  ariaLabel?: string;
  title?: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const prefersReduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.4 });

  const handleMove = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled || prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    x.set(Math.max(-6, Math.min(6, dx * strength)));
    y.set(Math.max(-4, Math.min(4, dy * strength)));
  };

  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      whileTap={disabled || prefersReduced ? undefined : { scale: 0.96 }}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      className={`ios-btn ${sheen ? 'mp-cta-sheen' : ''} ${className}`}
    >
      {children}
    </motion.button>
  );
}

/**
 * Adapted from motion-primitives `animated-tabs.tsx` & `pill-tabs`:
 * Spring-animated Liquid Glass segmented tab switcher with shared `layoutId`.
 */
export function AnimatedSegmentedControl<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  isDark,
  className = '',
  itemClassName = '',
}: {
  items: { id: T; label: string; shortLabel?: string; badge?: number | string }[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  isDark?: boolean;
  className?: string;
  itemClassName?: string;
}) {
  const containerTheme =
    isDark === undefined
      ? 'bg-white/45 dark:bg-white/[0.06] border-white/60 dark:border-white/[0.14]'
      : isDark
        ? 'bg-white/[0.06] border-white/[0.14]'
        : 'bg-white/50 border-black/[0.08]';

  const inactiveText =
    isDark === undefined
      ? 'text-[#5C5E68] dark:text-white/62 hover:text-[#111113] dark:hover:text-white/95'
      : isDark
        ? 'text-white/62 hover:text-white/95'
        : 'text-black/62 hover:text-black/95';

  const activePillTheme =
    isDark === undefined
      ? 'bg-[#111113]/[0.84] dark:bg-white/[0.20] border border-black/[0.14] dark:border-white/[0.28] shadow-[0_6px_18px_rgba(17,17,19,0.18)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.32)]'
      : isDark
        ? 'bg-white/[0.20] border border-white/[0.28] shadow-[0_6px_20px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.32)]'
        : 'bg-[#111113]/[0.84] border border-black/[0.14] shadow-[0_6px_18px_rgba(17,17,19,0.18)]';

  const rootWidthCls = className.includes('w-full') ? 'w-full' : 'inline-flex max-w-full';

  return (
    <Tabs.Root
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className={rootWidthCls}
    >
      <Tabs.List
        className={`inline-flex items-center gap-1 p-1 rounded-[18px] border backdrop-blur-2xl ${containerTheme} ${className}`}
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <Tabs.Trigger
              key={item.id}
              value={item.id}
              onClick={() => {
                if (item.id !== value) onChange(item.id);
              }}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold rounded-[13px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#536DFF]/70 ${
                active ? 'text-white' : inactiveText
              } ${itemClassName}`}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={MP_SPRING}
                  className={`absolute inset-0 -z-10 rounded-[13px] ${activePillTheme}`}
                />
              )}
              {item.shortLabel ? (
                <>
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </>
              ) : (
                <span>{item.label}</span>
              )}
              {item.badge !== undefined && item.badge !== 0 && (
                <span className="font-mono text-[10px] opacity-80 tabular-nums">
                  {item.badge}
                </span>
              )}
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
    </Tabs.Root>
  );
}

/**
 * iOS Control Center / visionOS Glass Toggle Tile
 */
export function ControlCenterTile({
  active,
  icon,
  label,
  stateLabel,
  onClick,
  isDark,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  stateLabel: string;
  onClick: () => void;
  isDark: boolean;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      aria-pressed={active}
      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
      onClick={onClick}
      className={`ios-btn p-3.5 rounded-[20px] border text-left flex items-center gap-3 transition-all backdrop-blur-2xl ${
        active
          ? isDark
            ? 'bg-white/[0.19] border-white/[0.32] text-white shadow-[0_10px_26px_rgba(83,109,255,0.22),inset_0_1px_0_rgba(255,255,255,0.34)]'
            : 'bg-[#111113]/[0.84] border-black/[0.18] text-white shadow-[0_10px_24px_rgba(17,17,19,0.18)]'
          : isDark
            ? 'bg-white/[0.06] border-white/[0.11] text-white/80 hover:bg-white/[0.10]'
            : 'bg-white/55 border-black/[0.07] text-[#111113] hover:bg-white/80'
      }`}
    >
      <div
        className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 transition-colors ${
          active
            ? isDark
              ? 'bg-[#536DFF] text-white shadow-sm'
              : 'bg-white/18 text-white'
            : isDark
              ? 'bg-white/[0.08] text-white/60'
              : 'bg-black/[0.05] text-black/55'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold leading-tight truncate">{label}</div>
        <div
          className={`text-[11px] font-medium mt-0.5 truncate ${
            active
              ? isDark
                ? 'text-white/80'
                : 'text-white/75'
              : isDark
                ? 'text-white/50'
                : 'text-black/50'
          }`}
        >
          {stateLabel}
        </div>
      </div>
    </motion.button>
  );
}

/**
 * Adapted from Magic UI `blur-fade` & Motion `staggerChildren`:
 * Staggered GPU-composited list/grid entrance container and item.
 */
export function StaggerGroup({
  children,
  className = '',
  stagger = 0.045,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 6 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.20, ease: MP_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Adapted from Origin UI & shadcn/ui:
 * Accessible frosted input with optional prefix glyph (e.g. '@') and inline clear button.
 */
export function PrefixedGlassInput({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
  prefix,
  maxLength,
  inputCls,
  isDark,
  clearLabel = 'Clear',
  className = '',
  inputClassName = '',
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  prefix?: ReactNode;
  maxLength?: number;
  inputCls: string;
  isDark: boolean;
  clearLabel?: string;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <div
      className={`relative flex items-center rounded-[16px] border transition-colors focus-within:ring-2 focus-within:ring-[#536DFF]/55 ${inputCls} ${className}`}
    >
      {prefix && (
        <span
          aria-hidden="true"
          className={`pl-3 pr-1 text-xs font-mono font-bold select-none shrink-0 ${
            isDark ? 'text-white/45' : 'text-black/45'
          }`}
        >
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        aria-label={ariaLabel || placeholder}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full min-w-0 bg-transparent min-h-[44px] text-xs sm:text-sm font-mono focus:outline-none ${
          prefix ? 'pl-0.5' : 'pl-3.5'
        } ${value ? 'pr-9' : 'pr-3.5'} ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={clearLabel}
          className={`absolute right-1.5 w-8 h-8 rounded-full inline-flex items-center justify-center text-sm leading-none transition-colors ${
            isDark
              ? 'text-white/50 hover:text-white hover:bg-white/[0.12]'
              : 'text-black/45 hover:text-black hover:bg-black/[0.08]'
          }`}
        >
          ×
        </button>
      )}
    </div>
  );
}
