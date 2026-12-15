import { useMemo, useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  ChevronRight,
  Copy,
  Download,
  Sparkles,
} from 'lucide-react';
import type { MiniAppState } from '../../api';
import { sortFreeGems, type GemSortMode } from './dashboardMetrics';
import {
  AnimatedCounter,
  MagneticActionButton,
  SpotlightSurface,
  StaggerGroup,
  StaggerItem,
  triggerTelegramHaptic,
} from './iosMotion';
import { AnimatedSegmentedControl } from '../ui/motionPrimitives';
import type { getMiniAppCopy } from './miniAppCopy';
import {
  isPalindromeWord,
  rarityAccent,
  type MiniAppThemeTokens,
  type SheetLotPayload,
} from './miniAppTheme';

interface GemsTabProps {
  state: MiniAppState;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  copiedGem: string | null;
  pendingActions?: Set<string>;
  onSave: (username: string) => void;
  onCopy: (username: string) => void;
  onSkip: (username: string) => void;
  onLock: (username: string) => void;
  onInspect: (lot: SheetLotPayload) => void;
  onShareStory: (lot: { username: string; ton: number; note: string }) => void;
}

export function GemsTab({
  state,
  copy,
  tokens,
  copiedGem,
  pendingActions,
  onSave,
  onCopy,
  onSkip,
  onLock,
  onInspect,
  onShareStory,
}: GemsTabProps) {
  const [sortBy, setSortBy] = useState<GemSortMode>('ton');
  const {
    isDark,
    cardCls,
    titaniumCls,
    mutedCls,
    primaryBtnCls,
    subBtnCls,
    dangerBtnCls,
    accentTextCls,
    positiveTextCls,
  } = tokens;

  const trackerItems = state.fragmentTracker || [];
  const sortedGems = useMemo(
    () => sortFreeGems(state.freeGems, sortBy),
    [state.freeGems, sortBy],
  );

  return (
    <div className="space-y-4">
      <div
        className={`p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 ${cardCls}`}
      >
        <div className="flex items-baseline gap-2 px-1">
          <span className="ios-title text-base font-bold tabular-nums">
            <AnimatedCounter value={state.freeGems.length} />
          </span>
          <span className={`text-xs font-medium ${mutedCls}`}>
            {copy.foundCount}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {state.freeGems.length > 1 && (
            <AnimatedSegmentedControl
              layoutId="miniapp-gems-sort"
              isDark={isDark}
              value={sortBy}
              onChange={(next) => {
                triggerTelegramHaptic('selection');
                setSortBy(next);
              }}
              itemClassName="px-3 min-h-[40px] text-[11px]"
              items={[
                { id: 'ton', label: copy.sortTon },
                { id: 'recent', label: copy.sortRecent },
                { id: 'length', label: copy.sortLength },
              ]}
            />
          )}

          <a
            href="/api/export/pack"
            download="gems-pack.txt"
            className={`ios-pill ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
          >
            <Download className="w-3.5 h-3.5" />
            {copy.exportPack}
          </a>
        </div>
      </div>

      {sortedGems.length === 0 ? (
        <div className={`p-10 text-center text-xs ${cardCls} ${mutedCls}`}>
          {copy.noGemsEmpty}
        </div>
      ) : (
        <StaggerGroup
          key={sortBy}
          className="grid grid-cols-1 lg:grid-cols-2 gap-3.5"
          stagger={0.04}
        >
          {sortedGems.map((gem) => {
            const rarity = rarityAccent(gem.estimateTon, isDark, copy);
            const matchedTracker = trackerItems.find(
              (t) =>
                t.username === gem.username ||
                t.similarHandles.includes(gem.username),
            );
            const itemBusy = Boolean(
              pendingActions?.has(`save:${gem.username}`) ||
                pendingActions?.has(`skip:${gem.username}`) ||
                pendingActions?.has(`lock:${gem.username}`),
            );
            return (
              <StaggerItem key={gem.username}>
                <SpotlightSurface
                  spotlightColor={
                    isDark ? 'rgba(130, 148, 255, 0.16)' : 'rgba(67, 91, 255, 0.10)'
                  }
                  backdropSlot={
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 ${rarity.auraCls}`}
                    />
                  }
                  className={`ios-press-card p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full ${cardCls}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerTelegramHaptic('light');
                      onInspect({
                        kind: 'gem',
                        username: gem.username,
                        ton: gem.estimateTon,
                        isWord: gem.isWord,
                        status: gem.status,
                        note: gem.note,
                        tracker: matchedTracker || null,
                      });
                    }}
                    className="w-full text-left space-y-2 min-h-[44px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-semibold ${rarity.colorCls}`}>
                        {rarity.label}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-[10px] font-mono text-xs font-bold tabular-nums ${titaniumCls}`}
                      >
                        ≈ {gem.estimateTon} TON
                      </span>
                    </div>

                    <div className="font-mono font-bold text-lg sm:text-xl tracking-tight truncate">
                      @{gem.username}
                    </div>

                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      {gem.isWord ? copy.realWordTag : copy.brandTag} ·{' '}
                      {gem.username.length} {copy.lettersWord}
                      {isPalindromeWord(gem.username)
                        ? ` · ${copy.palindromeTag}`
                        : ''}
                      {gem.note ? ` · ${gem.note}` : ''}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <MagneticActionButton
                        disabled={itemBusy}
                        onClick={() => onSave(gem.username)}
                        className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${primaryBtnCls}`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        {copy.saveBtn}
                      </MagneticActionButton>
                      <button
                        type="button"
                        aria-label={`${copy.copyBtn} @${gem.username}`}
                        onClick={() => onCopy(gem.username)}
                        className={`ios-btn inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] ${subBtnCls}`}
                      >
                        {copiedGem === gem.username ? (
                          <Check className={`w-4 h-4 ${positiveTextCls}`} />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerTelegramHaptic('light');
                          onShareStory({
                            username: gem.username,
                            ton: gem.estimateTon,
                            note: gem.note,
                          });
                        }}
                        aria-label={copy.storiesBtn}
                        className={`ios-btn inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] ${subBtnCls}`}
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={itemBusy}
                        onClick={() => onSkip(gem.username)}
                        className={`ios-btn px-3 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${subBtnCls}`}
                      >
                        {copy.hideBtn}
                      </button>
                      <button
                        type="button"
                        disabled={itemBusy}
                        onClick={() => onLock(gem.username)}
                        aria-label={copy.lockTgBtn}
                        className={`ios-btn inline-flex items-center gap-1 px-3 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${dangerBtnCls}`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{copy.lockTgBtn}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerTelegramHaptic('light');
                        onInspect({
                          kind: 'gem',
                          username: gem.username,
                          ton: gem.estimateTon,
                          isWord: gem.isWord,
                          status: gem.status,
                          note: gem.note,
                          tracker: matchedTracker || null,
                        });
                      }}
                      aria-label={`${copy.detailsBtn} @${gem.username}`}
                      className={`ios-btn shrink-0 inline-flex items-center gap-0.5 text-xs font-semibold px-2.5 min-h-[44px] whitespace-nowrap ${accentTextCls}`}
                    >
                      {copy.detailsBtn}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </SpotlightSurface>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      )}
    </div>
  );
}
