import { ExternalLink, RefreshCw, TrendingDown } from 'lucide-react';
import type { MiniAppState } from '../../api';
import {
  CinematicCard,
  FragmentSparkline,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  triggerTelegramHaptic,
} from './iosMotion';
import type { getMiniAppCopy } from './miniAppCopy';
import type { MiniAppThemeTokens, SheetLotPayload } from './miniAppTheme';

interface BidsTabProps {
  state: MiniAppState;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  busy: boolean;
  onCheckWatchAll: () => void;
  onInspect: (lot: SheetLotPayload) => void;
}

export function BidsTab({
  state,
  copy,
  tokens,
  busy,
  onCheckWatchAll,
  onInspect,
}: BidsTabProps) {
  const {
    isDark,
    cardCls,
    titaniumCls,
    mutedCls,
    primaryBtnCls,
    subBtnCls,
    positiveTextCls,
  } = tokens;
  const trackerItems = state.fragmentTracker || [];
  const bidAlerts = state.fragmentAlerts || [];

  return (
    <div className="space-y-4">
      <CinematicCard isDark={isDark} glow className="p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="ios-title text-base sm:text-lg font-bold flex items-center gap-2">
            <TrendingDown className={`w-4 h-4 ${positiveTextCls}`} />
            {copy.bidsHeroTitle}
          </h2>
          <button
            type="button"
            disabled={busy || (state.watchlist || []).length === 0}
            onClick={onCheckWatchAll}
            className={`ios-pill ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${primaryBtnCls}`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {copy.sniperCheckBtn}
          </button>
        </div>
        <p className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${mutedCls}`}>
          {copy.bidsHeroSub}
        </p>
      </CinematicCard>

      {bidAlerts.length > 0 && (
        <SpotlightSurface
          spotlightColor={
            isDark ? 'rgba(48, 209, 88, 0.15)' : 'rgba(16, 185, 129, 0.10)'
          }
          className={`p-5 space-y-3 ${cardCls}`}
        >
          <h3 className="ios-title text-sm font-bold">
            {copy.bidsAlertsTitle} ({bidAlerts.length})
          </h3>
          <div className="space-y-2.5">
            {bidAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-3.5 rounded-[18px] border flex items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-emerald-500/14 border-emerald-400/28'
                    : 'bg-emerald-50/90 border-emerald-300/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm">
                      @{alert.username}
                    </span>
                    <span className={`font-mono text-xs font-bold tabular-nums ${positiveTextCls}`}>
                      -{alert.dropPercent}%
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 font-mono tabular-nums ${mutedCls}`}>
                    {alert.previousPriceTon} TON → {alert.currentPriceTon} TON
                    {alert.similarTo
                      ? ` · ${copy.similarLabel}: @${alert.similarTo}`
                      : ''}
                  </p>
                </div>
                <a
                  href={`https://fragment.com/username/${alert.username}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`ios-btn shrink-0 inline-flex items-center gap-1 px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
                >
                  {copy.openFragment}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </SpotlightSurface>
      )}

      <section className="space-y-3">
        <h3 className={`px-1 text-xs font-semibold ${mutedCls}`}>
          {copy.bidsTrackedTitle} ({trackerItems.length})
        </h3>
        {trackerItems.length === 0 ? (
          <div className={`p-10 text-center text-xs ${cardCls} ${mutedCls}`}>
            {copy.bidsEmpty}
          </div>
        ) : (
          <StaggerGroup
            className="grid grid-cols-1 lg:grid-cols-2 gap-3.5"
            stagger={0.04}
          >
            {trackerItems.map((item) => (
              <StaggerItem key={item.username}>
                <SpotlightSurface
                  spotlightColor={
                    isDark ? 'rgba(130, 148, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
                  }
                  className={`ios-press-card h-full ${cardCls}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerTelegramHaptic('light');
                      onInspect({ kind: 'tracker', tracker: item });
                    }}
                    className="w-full text-left p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-lg truncate">
                            @{item.username}
                          </span>
                          {item.dropPercent > 0 && (
                            <span className={`font-mono text-xs font-bold tabular-nums ${positiveTextCls}`}>
                              -{item.dropPercent}%
                            </span>
                          )}
                        </div>
                        {item.minPriceTon !== null && (
                          <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                            {copy.minFloorLabel}: {item.minPriceTon} TON
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="text-base sm:text-lg font-bold tabular-nums">
                          {item.currentPriceTon ?? '—'} TON
                        </div>
                      </div>
                    </div>

                    <div className={`p-3 rounded-[16px] ${titaniumCls}`}>
                      <FragmentSparkline
                        history={item.history}
                        isDark={isDark}
                        dropPercent={item.dropPercent}
                      />
                    </div>

                    {item.similarHandles.length > 0 && (
                      <p className={`text-[11px] font-mono truncate ${mutedCls}`}>
                        {copy.similarLabel}:{' '}
                        {item.similarHandles.map((sim) => `@${sim}`).join(' · ')}
                      </p>
                    )}
                  </button>
                </SpotlightSurface>
              </StaggerItem>
            ))}
          </StaggerGroup>
        )}
      </section>
    </div>
  );
}
