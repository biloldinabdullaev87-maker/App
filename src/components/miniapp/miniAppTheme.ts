import type { FragmentTrackerItem } from '../../api';

export type MiniTab = 'home' | 'search' | 'free' | 'bids' | 'saved' | 'admin';

export type SheetLotPayload =
  | {
      kind: 'gem';
      username: string;
      ton: number;
      isWord: boolean;
      status: 'free' | 'taken' | 'fragment' | 'locked';
      note: string;
      tracker?: FragmentTrackerItem | null;
    }
  | {
      kind: 'tracker';
      tracker: FragmentTrackerItem;
    };

export interface MiniAppThemeTokens {
  isDark: boolean;
  rootBg: string;
  cardCls: string;
  titaniumCls: string;
  mutedCls: string;
  subtleBorder: string;
  dividerCls: string;
  inputCls: string;
  primaryBtnCls: string;
  subBtnCls: string;
  activeBtnCls: string;
  positiveBtnCls: string;
  dangerBtnCls: string;
  accentHex: string;
}

export function createMiniAppThemeTokens(
  isDark: boolean,
  tgAccent?: string,
): MiniAppThemeTokens {
  return {
    isDark,
    rootBg: isDark
      ? 'bg-[#05060B] text-[#F5F5F7]'
      : 'bg-[#EEF1F8] text-[#111113]',
    cardCls: isDark ? 'ios-card-dark' : 'ios-card-light',
    titaniumCls: isDark ? 'lg-titanium-dark' : 'lg-titanium-light',
    mutedCls: isDark ? 'text-white/62' : 'text-[#5C5E68]',
    subtleBorder: isDark ? 'border-white/[0.12]' : 'border-black/[0.08]',
    dividerCls: isDark ? 'divide-white/[0.09]' : 'divide-black/[0.07]',
    inputCls: isDark
      ? 'bg-white/[0.07] border-white/[0.15] text-white placeholder:text-white/38 focus:border-[#7086FF]/70 focus:bg-white/[0.11] focus:outline-none backdrop-blur-xl'
      : 'bg-white/65 border-black/[0.09] text-[#111113] placeholder:text-black/42 focus:border-[#435BFF]/45 focus:bg-white/90 focus:outline-none backdrop-blur-xl',
    // Dark theme: white translucent frosted ("белые, но не полностью")
    // Light theme: dark translucent frosted ("тёмные, но не полные")
    primaryBtnCls: isDark
      ? 'bg-white/[0.20] hover:bg-white/[0.27] active:bg-white/[0.22] text-white border border-white/[0.28] backdrop-blur-2xl shadow-[0_10px_28px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.32)]'
      : 'bg-[#111113]/[0.82] hover:bg-[#111113]/[0.90] active:bg-[#111113]/[0.84] text-white border border-black/[0.16] backdrop-blur-2xl shadow-[0_10px_26px_rgba(17,17,19,0.16),inset_0_1px_0_rgba(255,255,255,0.16)]',
    subBtnCls: isDark
      ? 'bg-white/[0.09] hover:bg-white/[0.15] active:bg-white/[0.12] text-white/92 border border-white/[0.14] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
      : 'bg-white/55 hover:bg-white/80 active:bg-white/65 text-[#111113] border border-black/[0.08] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.88)]',
    activeBtnCls: isDark
      ? 'bg-white/[0.25] text-white border border-white/[0.34] shadow-[0_6px_22px_rgba(83,109,255,0.22),inset_0_1px_0_rgba(255,255,255,0.34)] backdrop-blur-2xl'
      : 'bg-[#111113]/[0.84] text-white border border-black/[0.18] shadow-[0_6px_18px_rgba(17,17,19,0.16)] backdrop-blur-2xl',
    positiveBtnCls: isDark
      ? 'bg-white/[0.18] hover:bg-white/[0.25] text-emerald-300 border border-emerald-400/35 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
      : 'bg-[#111113]/[0.82] hover:bg-[#111113]/[0.90] text-emerald-300 border border-black/[0.14] backdrop-blur-2xl',
    dangerBtnCls: isDark
      ? 'bg-white/[0.09] hover:bg-white/[0.15] text-rose-300 border border-rose-400/30 backdrop-blur-2xl'
      : 'bg-white/60 hover:bg-rose-50 text-rose-600 border border-rose-500/20 backdrop-blur-2xl',
    accentHex: tgAccent || '#536DFF',
  };
}

export function isPalindromeWord(u: string): boolean {
  return u.length >= 5 && u === [...u].reverse().join('');
}

export function rarityAccent(
  ton: number,
  isDark: boolean,
  copy: { rarityTop: string; rarityRare: string; rarityGem: string },
) {
  if (ton >= 40) {
    return {
      label: copy.rarityTop,
      colorCls: isDark ? 'text-amber-300' : 'text-amber-700',
      auraCls: isDark
        ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(251,191,36,0.18),_transparent_55%)]'
        : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(245,158,11,0.14),_transparent_55%)]',
    };
  }
  if (ton >= 15) {
    return {
      label: copy.rarityRare,
      colorCls: isDark ? 'text-[#B2A6FF]' : 'text-[#435BFF]',
      auraCls: isDark
        ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(121,101,255,0.22),_transparent_55%)]'
        : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(83,109,255,0.14),_transparent_55%)]',
    };
  }
  return {
    label: copy.rarityGem,
    colorCls: isDark ? 'text-emerald-300' : 'text-emerald-700',
    auraCls: isDark
      ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(48,209,88,0.18),_transparent_55%)]'
      : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(16,185,129,0.13),_transparent_55%)]',
  };
}
