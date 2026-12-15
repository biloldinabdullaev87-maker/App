import { useMemo } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import type { MiniAppState } from '../../api';
import { computePortfolioMetrics } from './dashboardMetrics';
import {
  AnimatedCounter,
  CinematicCard,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  triggerTelegramHaptic,
} from './iosMotion';
import type { getMiniAppCopy } from './miniAppCopy';
import type { MiniAppThemeTokens } from './miniAppTheme';

interface SavedTabProps {
  state: MiniAppState;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  copiedGem: string | null;
  onCopy: (username: string) => void;
  onShareStory: (lot: { username: string; ton: number; note: string }) => void;
}

export function SavedTab({
  state,
  copy,
  tokens,
  copiedGem,
  onCopy,
  onShareStory,
}: SavedTabProps) {
  const {
    isDark,
    cardCls,
    mutedCls,
    dividerCls,
    primaryBtnCls,
    subBtnCls,
    accentTextCls,
    positiveTextCls,
  } = tokens;
  const metrics = useMemo(() => computePortfolioMetrics(state), [state]);

  return (
    <div className="space-y-4">
      <CinematicCard isDark={isDark} glow className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className={`text-xs font-medium ${mutedCls}`}>
              {copy.savedCount}: <AnimatedCounter value={state.saved.length} />
            </div>
            <div className="ios-title text-2xl sm:text-3xl font-bold mt-0.5 tabular-nums">
              {metrics.savedTotalTon > 0 ? (
                <>
                  ≈ <AnimatedCounter value={metrics.savedTotalTon} />{' '}
                  <span className={`text-base font-mono ${accentTextCls}`}>TON</span>
                </>
              ) : (
                copy.tabs.saved
              )}
            </div>
          </div>
          <a
            href="/api/export/pack"
            download="gems-pack.txt"
            className={`ios-pill ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold ${primaryBtnCls}`}
          >
            <Download className="w-3.5 h-3.5" />
            {copy.exportPack}
          </a>
        </div>
      </CinematicCard>

      <SpotlightSurface
        spotlightColor={
          isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
        }
        className={cardCls}
      >
        {state.saved.length === 0 ? (
          <div className={`p-10 text-center text-xs ${mutedCls}`}>
            {copy.noSavedEmpty}
          </div>
        ) : (
          <StaggerGroup className={`divide-y ${dividerCls}`} stagger={0.04}>
            {state.saved.map((item) => (
              <StaggerItem
                key={item.username}
                className="p-4 sm:px-5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono font-bold text-sm sm:text-base">
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${positiveTextCls}`} />
                    <span className="truncate">@{item.username}</span>
                  </div>
                  <div
                    className={`text-xs mt-0.5 font-mono tabular-nums ${mutedCls}`}
                  >
                    {item.estimateTon
                      ? `≈ ${item.estimateTon} TON`
                      : copy.tabs.saved}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`${copy.copyBtn} @${item.username}`}
                    onClick={() => onCopy(item.username)}
                    className={`ios-btn w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center ${subBtnCls}`}
                  >
                    {copiedGem === item.username ? (
                      <Check className={`w-4 h-4 ${positiveTextCls}`} />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={copy.storiesBtn}
                    onClick={() => {
                      triggerTelegramHaptic('light');
                      onShareStory({
                        username: item.username,
                        ton: item.estimateTon || 15,
                        note: copy.savedCount,
                      });
                    }}
                    className={`ios-btn w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center ${subBtnCls}`}
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className={`ios-btn inline-flex items-center gap-1 px-3.5 min-h-[44px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                  >
                    {copy.openLink}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        )}
      </SpotlightSurface>
    </div>
  );
}
