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
  accentTextCls: string;
  positiveTextCls: string;
  violetTextCls: string;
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
    mutedCls: isDark ? 'text-white/64' : 'text-[#545763]',
    subtleBorder: isDark ? 'border-white/[0.12]' : 'border-black/[0.08]',
    dividerCls: isDark ? 'divide-white/[0.09]' : 'divide-black/[0.07]',
    // Inputs & buttons sit inside glass cards: avoid redundant backdrop-blur stacking for crisp 60 FPS
    inputCls: isDark
      ? 'bg-white/[0.075] border-white/[0.15] text-white placeholder:text-white/42 focus:border-[#7086FF]/70 focus:bg-white/[0.11] focus:outline-none'
      : 'bg-white/75 border-black/[0.10] text-[#111113] placeholder:text-black/45 focus:border-[#435BFF]/55 focus:bg-white/95 focus:outline-none',
    primaryBtnCls: isDark
      ? 'bg-white/[0.21] hover:bg-white/[0.28] active:bg-white/[0.23] text-white border border-white/[0.30] shadow-[0_8px_22px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.34)]'
      : 'bg-[#111113]/[0.86] hover:bg-[#111113]/[0.94] active:bg-[#111113]/[0.88] text-white border border-black/[0.16] shadow-[0_8px_20px_rgba(17,17,19,0.16),inset_0_1px_0_rgba(255,255,255,0.18)]',
    subBtnCls: isDark
      ? 'bg-white/[0.095] hover:bg-white/[0.15] active:bg-white/[0.12] text-white/94 border border-white/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]'
      : 'bg-white/68 hover:bg-white/90 active:bg-white/78 text-[#111113] border border-black/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.92)]',
    activeBtnCls: isDark
      ? 'bg-white/[0.25] text-white border border-white/[0.34] shadow-[0_6px_18px_rgba(83,109,255,0.22),inset_0_1px_0_rgba(255,255,255,0.34)]'
      : 'bg-[#111113]/[0.86] text-white border border-black/[0.18] shadow-[0_6px_16px_rgba(17,17,19,0.16)]',
    positiveBtnCls: isDark
      ? 'bg-white/[0.18] hover:bg-white/[0.25] text-emerald-300 border border-emerald-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
      : 'bg-[#111113]/[0.86] hover:bg-[#111113]/[0.94] text-emerald-300 border border-black/[0.14]',
    dangerBtnCls: isDark
      ? 'bg-white/[0.09] hover:bg-white/[0.15] text-rose-300 border border-rose-400/32'
      : 'bg-white/72 hover:bg-rose-50 text-rose-700 border border-rose-500/25',
    accentTextCls: isDark ? 'text-[#8498FF]' : 'text-[#3447DB]',
    positiveTextCls: isDark ? 'text-emerald-400' : 'text-emerald-700',
    violetTextCls: isDark ? 'text-[#B2A6FF]' : 'text-[#5B45E0]',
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
        ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(251,191,36,0.16),_transparent_56%)]'
        : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(245,158,11,0.14),_transparent_56%)]',
    };
  }
  if (ton >= 15) {
    return {
      label: copy.rarityRare,
      colorCls: isDark ? 'text-[#B2A6FF]' : 'text-[#3447DB]',
      auraCls: isDark
        ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(121,101,255,0.20),_transparent_56%)]'
        : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(83,109,255,0.13),_transparent_56%)]',
    };
  }
  return {
    label: copy.rarityGem,
    colorCls: isDark ? 'text-emerald-300' : 'text-emerald-700',
    auraCls: isDark
      ? 'bg-[radial-gradient(circle_at_100%_0%,_rgba(48,209,88,0.16),_transparent_56%)]'
      : 'bg-[radial-gradient(circle_at_100%_0%,_rgba(16,185,129,0.12),_transparent_56%)]',
  };
}
