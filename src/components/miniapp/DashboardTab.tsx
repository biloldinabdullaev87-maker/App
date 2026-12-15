import { useMemo, useRef } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronRight,
  Copy,
  Crosshair,
  Gem,
  Search,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import type { MiniAppState } from '../../api';
import type { BotLang } from '../../bot/types';
import { computePortfolioMetrics } from './dashboardMetrics';
import {
  AnimatedCounter,
  BlurReveal,
  CinematicCard,
  ExpandableSection,
  LiquidAccessRing,
  MagneticActionButton,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  triggerTelegramHaptic,
  useKeynoteHeroTimeline,
} from './iosMotion';
import { SapphireVaultEmblem } from './SapphireVaultEmblem';
import { TesseractVaultEmblem } from './TesseractVaultEmblem';
import type { getMiniAppCopy } from './miniAppCopy';
import {
  rarityAccent,
  type MiniAppThemeTokens,
  type MiniTab,
  type SheetLotPayload,
} from './miniAppTheme';

interface DashboardTabProps {
  state: MiniAppState;
  lang: BotLang;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  hasAccess: boolean;
  canSearch: boolean;
  trialSearchesLeft: number;
  busy: boolean;
  copiedGem: string | null;
  copiedRef: boolean;
  onHuntPack: () => void;
  onOpenPaySheet: () => void;
  onOpenSpotlight: () => void;
  onSwitchTab: (tab: MiniTab) => void;
  onSaveGem: (username: string) => void;
  onCopyGem: (username: string) => void;
  onInspectLot: (lot: SheetLotPayload) => void;
  onCopyReferral: () => void;
}

export function DashboardTab({
  state,
  lang,
  copy,
  tokens,
  hasAccess,
  canSearch,
  trialSearchesLeft,
  busy,
  copiedGem,
  copiedRef,
  onHuntPack,
  onOpenPaySheet,
  onOpenSpotlight,
  onSwitchTab,
  onSaveGem,
  onCopyGem,
  onInspectLot,
  onCopyReferral,
}: DashboardTabProps) {
  const {
    isDark,
    cardCls,
    titaniumCls,
    mutedCls,
    subtleBorder,
    dividerCls,
    primaryBtnCls,
    subBtnCls,
    positiveBtnCls,
    accentTextCls,
    positiveTextCls,
    accentHex,
  } = tokens;

  const heroRef = useRef<HTMLDivElement>(null);
  useKeynoteHeroTimeline(heroRef);

  const metrics = useMemo(() => computePortfolioMetrics(state), [state]);
  const eff = state.effectiveFilter;
  const trackerItems = state.fragmentTracker || [];
  const topGems = state.freeGems.slice(0, 4);

  const planStatusText =
    state.user.role === 'admin'
      ? copy.adminBadge
      : state.user.activeSubscription
        ? `${state.user.remainingDays} ${copy.daysUnit}`
        : trialSearchesLeft > 0
          ? `${trialSearchesLeft}`
          : copy.unpaidBadge;

  const accessProgress =
    state.user.role === 'admin'
      ? 1
      : state.user.activeSubscription
        ? Math.min(1, Math.max(0.12, (state.user.remainingDays || 1) / 30))
        : trialSearchesLeft > 0
          ? Math.min(1, Math.max(0.2, trialSearchesLeft / 5))
          : 0.08;

  const strategySummaryParts = [
    `${eff.minTon}+ TON`,
    eff.lengthMode === '5'
      ? copy.lenOpts['5']
      : eff.lengthMode === '6'
        ? copy.lenOpts['6']
        : eff.lengthMode === '7_8'
          ? copy.lenOpts['7_8']
          : copy.lenOpts.any,
    eff.wordsOnly ? copy.wordsOnlyLabel : copy.brandTag,
    eff.mask ? `@${eff.mask}` : eff.prefix ? `@${eff.prefix}...` : null,
  ].filter(Boolean);

  return (
    <StaggerGroup className="space-y-4" stagger={0.04}>
      {/* Asymmetric Apple Keynote Stage Hero */}
      <StaggerItem>
        <CinematicCard isDark={isDark} glow beam className="p-5 sm:p-7">
          <div
            ref={heroRef}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center"
          >
            <div className="lg:col-span-6 space-y-4">
              <BlurReveal>
                <div
                  data-keynote-step
                  className="flex flex-wrap items-center gap-2 text-xs font-medium"
                >
                  <span className={`font-semibold ${accentTextCls}`}>
                    {copy.heroEyebrow}
                  </span>
                  <span className={mutedCls} aria-hidden="true">
                    ·
                  </span>
                  <span className={mutedCls}>@{state.user.username}</span>
                </div>

                <div
                  data-keynote-step
                  className="mt-2 flex items-baseline gap-2.5"
                >
                  <span className="ios-title text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">
                    <AnimatedCounter
                      value={
                        metrics.savedTotalTon > 0
                          ? metrics.savedTotalTon
                          : metrics.freeGemsTotalTon
                      }
                    />
                  </span>
                  <span className={`font-mono text-base sm:text-lg font-bold ${accentTextCls}`}>
                    TON
                  </span>
                </div>

                <p
                  data-keynote-step
                  className={`text-xs sm:text-sm mt-1.5 ${mutedCls}`}
                >
                  {metrics.savedTotalTon > 0
                    ? copy.dashboardHeroPortfolioLabel
                    : `${copy.dashboardHeroGemsLabel} · ${state.freeGems.length}`}
                </p>
              </BlurReveal>

              {/* Primary Frosted Action Deck */}
              <div
                data-keynote-step
                className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-1"
              >
                {canSearch ? (
                  <MagneticActionButton
                    sheen
                    disabled={busy}
                    onClick={onHuntPack}
                    className={`flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 min-h-[48px] px-4 text-xs sm:text-sm font-semibold whitespace-nowrap disabled:opacity-50 ${primaryBtnCls}`}
                  >
                    <Sparkles className="w-4 h-4 text-[#F5D98C] shrink-0" />
                    <span>
                      {busy
                        ? copy.quickSearchBusy
                        : !hasAccess && trialSearchesLeft > 0
                          ? `${copy.quickSearchTrial} (${trialSearchesLeft})`
                          : copy.quickSearchBtn}
                    </span>
                  </MagneticActionButton>
                ) : (
                  <MagneticActionButton
                    sheen
                    onClick={onOpenPaySheet}
                    className={`flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 min-h-[48px] px-4 text-xs sm:text-sm font-semibold whitespace-nowrap ${primaryBtnCls}`}
                  >
                    <Sparkles className="w-4 h-4 text-[#F5D98C] shrink-0" />
                    <span>{copy.openPaySheetBtn}</span>
                  </MagneticActionButton>
                )}

                <MagneticActionButton
                  onClick={() => {
                    triggerTelegramHaptic('light');
                    onOpenSpotlight();
                  }}
                  className={`flex-auto sm:flex-initial shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 text-xs sm:text-sm font-semibold whitespace-nowrap ${subBtnCls}`}
                >
                  <Search className="w-4 h-4" />
                  Spotlight
                </MagneticActionButton>
              </div>
            </div>

            {/* Brushed Titanium Console Deck: 3D Sapphire Emblem + Access Ring + 3D Tesseract + Real Totals */}
            <div
              data-keynote-step
              className={`lg:col-span-6 rounded-[20px] p-3.5 sm:p-4 flex flex-col gap-3.5 ${titaniumCls}`}
            >
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full">
                <SapphireVaultEmblem
                  isDark={isDark}
                  accentHex={accentHex}
                  ariaLabel={
                    lang === 'en'
                      ? 'Interactive 3D Sapphire Vault Emblem'
                      : 'Интерактивный 3D-кристалл'
                  }
                  onSpin={() => triggerTelegramHaptic('light')}
                />
                <LiquidAccessRing
                  isDark={isDark}
                  valueLabel={planStatusText}
                  caption={
                    !hasAccess && trialSearchesLeft > 0
                      ? copy.trialBadge.replace(':', '')
                      : copy.dashboardHeroPlanLabel
                  }
                  progress={accessProgress}
                  accentHex={accentHex}
                  onClick={() => {
                    triggerTelegramHaptic('light');
                    if (!hasAccess) {
                      onOpenPaySheet();
                    } else {
                      onSwitchTab('search');
                    }
                  }}
                />
                <TesseractVaultEmblem
                  isDark={isDark}
                  accentHex={accentHex}
                  ariaLabel={
                    lang === 'en'
                      ? 'Interactive 3D Tesseract Emblem'
                      : 'Интерактивный 3D-тессеракт'
                  }
                  onSpin={() => triggerTelegramHaptic('light')}
                />
              </div>

              <div className="w-full grid grid-cols-1 gap-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-[11px] truncate ${mutedCls}`}>
                    {copy.dashboardHeroGemsLabel}
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    <AnimatedCounter value={state.freeGems.length} />
                  </span>
                </div>
                <div
                  className={`pt-2 border-t flex items-baseline justify-between gap-2 ${subtleBorder}`}
                >
                  <span className={`text-[11px] truncate ${mutedCls}`}>
                    {copy.savedCount}
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    <AnimatedCounter value={state.saved.length} />
                  </span>
                </div>
                <div
                  className={`pt-2 border-t flex items-baseline justify-between gap-2 ${subtleBorder}`}
                >
                  <span className={`text-[11px] truncate ${mutedCls}`}>
                    {copy.dashboardHeroHuntsLabel}
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    <AnimatedCounter value={state.user.totalSearches} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CinematicCard>
      </StaggerItem>

      {/* 3-Tile Bento Quick Telemetry Strip */}
      <StaggerItem>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Top Gem Tile */}
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 145, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
            }
            className={`ios-press-card ${cardCls}`}
          >
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                if (metrics.topFreeGem) {
                  const matched = trackerItems.find(
                    (t) =>
                      t.username === metrics.topFreeGem?.username ||
                      t.similarHandles.includes(metrics.topFreeGem?.username || ''),
                  );
                  onInspectLot({
                    kind: 'gem',
                    username: metrics.topFreeGem.username,
                    ton: metrics.topFreeGem.estimateTon,
                    isWord: metrics.topFreeGem.isWord,
                    status: metrics.topFreeGem.status,
                    note: metrics.topFreeGem.note,
                    tracker: matched || null,
                  });
                } else {
                  onSwitchTab('free');
                }
              }}
              className="w-full p-4 flex items-center justify-between gap-3 text-left min-h-[82px]"
            >
              <div className="min-w-0">
                <div className={`text-[11px] font-medium ${mutedCls}`}>
                  {copy.dashboardTopGemLabel}
                </div>
                <div className="font-mono text-sm sm:text-base font-bold truncate mt-0.5">
                  {metrics.topFreeGem ? `@${metrics.topFreeGem.username}` : '—'}
                </div>
                <div className={`font-mono text-xs font-semibold tabular-nums mt-0.5 ${accentTextCls}`}>
                  {metrics.topFreeGem
                    ? `≈ ${metrics.topFreeGem.estimateTon} TON`
                    : copy.dashboardViewAll}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-white/[0.08]' : 'bg-black/[0.05]'
                }`}
              >
                <Gem className="w-4 h-4 text-[#8B75FF]" />
              </div>
            </button>
          </SpotlightSurface>

          {/* Sniper Targets Tile */}
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 145, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
            }
            className={`ios-press-card ${cardCls}`}
          >
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                onSwitchTab('search');
              }}
              className="w-full p-4 flex items-center justify-between gap-3 text-left min-h-[82px]"
            >
              <div className="min-w-0">
                <div className={`text-[11px] font-medium ${mutedCls}`}>
                  {copy.dashboardSniperLabel}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                  {metrics.sniperTotalCount}
                </div>
                <div className={`text-xs truncate mt-0.5 ${mutedCls}`}>
                  {metrics.sniperFreeCount > 0
                    ? `${metrics.sniperFreeCount} ${copy.dashboardSniperFreeLabel}`
                    : copy.dashboardSniperWatchingLabel}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-white/[0.08]' : 'bg-black/[0.05]'
                }`}
              >
                <Crosshair className={`w-4 h-4 ${accentTextCls}`} />
              </div>
            </button>
          </SpotlightSurface>

          {/* Bid Drops Tile */}
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(48, 209, 88, 0.14)' : 'rgba(16, 185, 129, 0.10)'
            }
            className={`ios-press-card ${cardCls}`}
          >
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                onSwitchTab('bids');
              }}
              className="w-full p-4 flex items-center justify-between gap-3 text-left min-h-[82px]"
            >
              <div className="min-w-0">
                <div className={`text-[11px] font-medium ${mutedCls}`}>
                  {copy.dashboardAlertsLabel}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                  {metrics.bidDropsCount}
                </div>
                <div className={`text-xs truncate mt-0.5 ${mutedCls}`}>
                  {trackerItems.length} {copy.tabs.bids.toLowerCase()}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-white/[0.08]' : 'bg-black/[0.05]'
                }`}
              >
                <TrendingDown className={`w-4 h-4 ${positiveTextCls}`} />
              </div>
            </button>
          </SpotlightSurface>
        </div>
      </StaggerItem>

      {/* Main Content Split: Showcase Gems Gallery + Strategy & Activity */}
      <StaggerItem className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Ready Gems Optical Gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="ios-title text-sm sm:text-base font-bold">
              {copy.dashboardRecentGemsTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                onSwitchTab('free');
              }}
              className={`ios-btn text-xs font-semibold min-h-[44px] px-2.5 inline-flex items-center gap-1 ${accentTextCls}`}
            >
              {copy.dashboardViewAll} ({state.freeGems.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topGems.length === 0 ? (
            <div className={`p-8 text-center text-xs ${cardCls} ${mutedCls}`}>
              {copy.noGemsEmpty}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {topGems.map((gem) => {
                const rarity = rarityAccent(gem.estimateTon, isDark, copy);
                const matched = trackerItems.find(
                  (t) =>
                    t.username === gem.username ||
                    t.similarHandles.includes(gem.username),
                );
                return (
                  <SpotlightSurface
                    key={gem.username}
                    spotlightColor={
                      isDark ? 'rgba(130, 148, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
                    }
                    backdropSlot={
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${rarity.auraCls}`}
                      />
                    }
                    className={`ios-press-card p-4 flex flex-col justify-between gap-3.5 ${cardCls}`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onInspectLot({
                          kind: 'gem',
                          username: gem.username,
                          ton: gem.estimateTon,
                          isWord: gem.isWord,
                          status: gem.status,
                          note: gem.note,
                          tracker: matched || null,
                        })
                      }
                      className="text-left space-y-1.5 w-full min-h-[44px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-semibold ${rarity.colorCls}`}>
                          {rarity.label}
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums">
                          ≈ {gem.estimateTon} TON
                        </span>
                      </div>
                      <div className="font-mono text-base sm:text-lg font-bold truncate">
                        @{gem.username}
                      </div>
                      <div className={`text-[11px] truncate ${mutedCls}`}>
                        {gem.isWord ? copy.realWordTag : copy.brandTag} ·{' '}
                        {gem.username.length} {copy.lettersWord}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSaveGem(gem.username)}
                        className={`ios-btn flex-1 min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${positiveBtnCls}`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        {copy.saveBtn}
                      </button>
                      <button
                        type="button"
                        aria-label={`${copy.copyBtn} @${gem.username}`}
                        onClick={() => onCopyGem(gem.username)}
                        className={`ios-btn w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center shrink-0 ${subBtnCls}`}
                      >
                        {copiedGem === gem.username ? (
                          <Check className={`w-4 h-4 ${positiveTextCls}`} />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </SpotlightSurface>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Expandable Strategy + Activity & Referral */}
        <div className="lg:col-span-5 space-y-3.5">
          <ExpandableSection
            title={copy.dashboardStrategyTitle}
            summary={strategySummaryParts.join(' · ')}
            isDark={isDark}
          >
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className={`p-2.5 rounded-[14px] ${titaniumCls}`}>
                  <span className={`block text-[10px] ${mutedCls}`}>
                    {copy.minTonLabel}
                  </span>
                  <span className="font-mono font-semibold mt-0.5 block">
                    {eff.minTon}+ TON
                  </span>
                </div>
                <div className={`p-2.5 rounded-[14px] ${titaniumCls}`}>
                  <span className={`block text-[10px] ${mutedCls}`}>
                    {copy.lengthLabel}
                  </span>
                  <span className="font-semibold mt-0.5 block">
                    {copy.lenOpts[eff.lengthMode || 'any']}
                  </span>
                </div>
                <div className={`p-2.5 rounded-[14px] ${titaniumCls}`}>
                  <span className={`block text-[10px] ${mutedCls}`}>
                    {copy.patternLabel}
                  </span>
                  <span className="font-semibold mt-0.5 block truncate">
                    {copy.patterns[eff.pattern || 'any']}
                  </span>
                </div>
                <div className={`p-2.5 rounded-[14px] ${titaniumCls}`}>
                  <span className={`block text-[10px] ${mutedCls}`}>
                    {copy.pushesLabel}
                  </span>
                  <span className="font-semibold mt-0.5 block">
                    {eff.notifyOnFind ? copy.on : copy.off}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerTelegramHaptic('light');
                  onSwitchTab('search');
                }}
                className={`ios-btn w-full min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
              >
                {copy.dashboardStrategyAction}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </ExpandableSection>

          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(120, 140, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
            }
            className={`p-4 sm:p-5 space-y-3 ${cardCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="ios-title text-sm font-bold">
                {copy.dashboardActivityTitle}
              </h2>
              {state.referral && (
                <span className={`text-[11px] font-mono font-semibold tabular-nums ${positiveTextCls}`}>
                  {state.referral.count} {copy.referralInvites} · +
                  {state.referral.daysEarned} {copy.daysUnit}
                </span>
              )}
            </div>

            {metrics.recentActivity.length === 0 ? (
              <p className={`text-xs py-4 text-center ${mutedCls}`}>
                {copy.dashboardNoActivity}
              </p>
            ) : (
              <div className={`divide-y ${dividerCls}`}>
                {metrics.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{act.label}</div>
                      <div className={`text-[11px] truncate ${mutedCls}`}>
                        {act.meta === 'saved'
                          ? copy.tabs.saved
                          : act.meta === 'word'
                            ? copy.realWordTag
                            : act.meta === 'brand'
                              ? copy.brandTag
                              : act.meta}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        act.status === 'positive'
                          ? positiveTextCls
                          : mutedCls
                      }`}
                    >
                      {act.valueText}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {state.referral && (
              <div
                className={`pt-3 border-t flex items-center justify-between gap-2 ${subtleBorder}`}
              >
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <Users className={`w-4 h-4 shrink-0 ${positiveTextCls}`} />
                  <span className={`truncate ${mutedCls}`}>
                    {copy.referralTitle}: +{state.referral.bonusDays}{' '}
                    {copy.daysUnit}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCopyReferral}
                  className={`ios-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
                >
                  {copiedRef ? (
                    <>
                      <Check className={`w-3.5 h-3.5 ${positiveTextCls}`} />
                      {copy.copiedBtn}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {lang === 'en' ? 'Invite Link' : 'Ссылка'}
                    </>
                  )}
                </button>
              </div>
            )}
          </SpotlightSurface>
        </div>
      </StaggerItem>
    </StaggerGroup>
  );
}
