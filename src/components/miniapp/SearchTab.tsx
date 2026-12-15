import { motion } from 'motion/react';
import {
  Ban,
  Bell,
  BellOff,
  Check,
  Copy,
  Crosshair,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Users,
} from 'lucide-react';
import type { MiniAppState, updateMiniAppFilters } from '../../api';
import type { UsernameLengthMode, UsernamePattern } from '../../bot/types';
import {
  CinematicCard,
  ControlCenterTile,
  LiquidSkeleton,
  MagneticActionButton,
  PrefixedGlassInput,
  SpotlightSurface,
  triggerTelegramHaptic,
} from './iosMotion';
import { AnimatedSegmentedControl } from '../ui/motionPrimitives';
import type { getMiniAppCopy } from './miniAppCopy';
import type { MiniAppThemeTokens } from './miniAppTheme';

interface SearchTabProps {
  state: MiniAppState;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  hasAccess: boolean;
  canSearch: boolean;
  trialSearchesLeft: number;
  busy: boolean;
  checkWord: string;
  onChangeCheckWord: (v: string) => void;
  checkedCard: {
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    note: string;
  } | null;
  maskInput: string;
  onChangeMaskInput: (v: string) => void;
  prefixInput: string;
  onChangePrefixInput: (v: string) => void;
  watchInput: string;
  onChangeWatchInput: (v: string) => void;
  copiedRef: boolean;
  maskError?: string | null;
  prefixError?: string | null;
  checkError?: string | null;
  watchError?: string | null;
  pendingActions?: Set<string>;
  onFindPack: () => void;
  onApplyFilterPatch: (patch: Parameters<typeof updateMiniAppFilters>[0]) => void;
  onOpenSpotlight: () => void;
  onCheckOne: (e: React.FormEvent) => void;
  onSave: (username: string) => void;
  onLock: (username: string) => void;
  onAddWatch: (username: string) => void;
  onRemoveWatch: (username: string) => void;
  onCheckWatchAll: () => void;
  onCopyReferral: () => void;
}

export function SearchTab({
  state,
  copy,
  tokens,
  hasAccess,
  canSearch,
  trialSearchesLeft,
  busy,
  checkWord,
  onChangeCheckWord,
  checkedCard,
  maskInput,
  onChangeMaskInput,
  prefixInput,
  onChangePrefixInput,
  watchInput,
  onChangeWatchInput,
  copiedRef,
  maskError,
  prefixError,
  checkError,
  watchError,
  pendingActions,
  onFindPack,
  onApplyFilterPatch,
  onOpenSpotlight,
  onCheckOne,
  onSave,
  onLock,
  onAddWatch,
  onRemoveWatch,
  onCheckWatchAll,
  onCopyReferral,
}: SearchTabProps) {
  const {
    isDark,
    cardCls,
    titaniumCls,
    mutedCls,
    dividerCls,
    subtleBorder,
    inputCls,
    primaryBtnCls,
    subBtnCls,
    activeBtnCls,
    positiveBtnCls,
    dangerBtnCls,
    accentTextCls,
    positiveTextCls,
    accentHex,
  } = tokens;

  const eff = state.effectiveFilter || {
    minTon: state.settings.minTon,
    wordsOnly: state.settings.wordsOnly,
    pattern: 'any' as UsernamePattern,
    lengthMode: 'any' as UsernameLengthMode,
    prefix: '',
    mask: '',
    notifyOnFind: true,
  };
  const pf = state.personalFilter || {
    minTon: null,
    wordsOnly: null,
    pattern: 'any' as UsernamePattern,
    lengthMode: 'any' as UsernameLengthMode,
    prefix: '',
    mask: '',
    notifyOnFind: true,
  };

  return (
    <div className="space-y-4">
      {/* Full-Width Optical Command Launch Bar */}
      <CinematicCard isDark={isDark} glow beam className="p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="ios-title text-lg sm:text-xl font-bold">
                {copy.quickSearchTitle}
              </h2>
              <span className={`text-xs font-mono ${mutedCls}`}>
                · {eff.minTon}+ TON
                {eff.mask
                  ? ` · @${eff.mask}`
                  : eff.prefix
                    ? ` · @${eff.prefix}...`
                    : ''}
              </span>
            </div>
            <p className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${mutedCls}`}>
              {copy.quickSearchSub}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <MagneticActionButton
              sheen
              disabled={busy || !canSearch}
              onClick={onFindPack}
              className={`flex-1 lg:flex-initial inline-flex items-center justify-center gap-2 min-h-[48px] px-5 text-sm font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
            >
              <Sparkles className="w-4 h-4 text-[#F5D98C]" />
              {busy
                ? copy.quickSearchBusy
                : !hasAccess && trialSearchesLeft > 0
                  ? `${copy.quickSearchTrial} (${trialSearchesLeft})`
                  : copy.quickSearchBtn}
            </MagneticActionButton>
            <button
              type="button"
              onClick={onOpenSpotlight}
              className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
            >
              <Search className="w-4 h-4" />
              Spotlight
            </button>
          </div>
        </div>
        {busy && (
          <div className="mt-4">
            <LiquidSkeleton isDark={isDark} rows={2} />
          </div>
        )}
      </CinematicCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Studio Console: Smart Filters */}
        <div className="lg:col-span-6 space-y-4">
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
            }
            className={`p-5 space-y-4 ${cardCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="ios-title text-base font-bold flex items-center gap-2">
                <SlidersHorizontal
                  className="w-4 h-4"
                  style={{ color: accentHex }}
                />
                {copy.filtersTitle}
              </h2>
              <button
                type="button"
                onClick={() => onApplyFilterPatch({ reset: true })}
                className={`ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {copy.filtersReset}
              </button>
            </div>

            {/* Length Mode */}
            <div>
              <div className={`text-[11px] font-semibold mb-1.5 ${mutedCls}`}>
                {copy.lengthLabel}
              </div>
              <AnimatedSegmentedControl
                layoutId="miniapp-search-length"
                isDark={isDark}
                value={eff.lengthMode || 'any'}
                onChange={(next) => {
                  triggerTelegramHaptic('selection');
                  onApplyFilterPatch({ lengthMode: next });
                }}
                className="w-full grid grid-cols-4"
                itemClassName="px-1.5 min-h-[44px]"
                items={[
                  { id: 'any', label: copy.lenOpts.any },
                  { id: '5', label: copy.lenOpts['5'] },
                  { id: '6', label: copy.lenOpts['6'] },
                  { id: '7_8', label: copy.lenOpts['7_8'] },
                ]}
              />
            </div>

            {/* Min TON inside Brushed Titanium Well */}
            <div>
              <div className={`text-[11px] font-semibold mb-1.5 ${mutedCls}`}>
                {copy.minTonLabel}
              </div>
              <div className={`p-1.5 rounded-[18px] grid grid-cols-4 gap-1.5 ${titaniumCls}`}>
                {[5, 10, 20, 40].map((val) => {
                  const active = eff.minTon === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        onApplyFilterPatch({
                          minTon: pf.minTon === val ? null : val,
                        })
                      }
                      className={`ios-btn min-h-[44px] rounded-[13px] text-xs font-mono font-semibold tabular-nums ${
                        active ? activeBtnCls : subBtnCls
                      }`}
                    >
                      {val}+
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pattern */}
            <div>
              <div className={`text-[11px] font-semibold mb-1.5 ${mutedCls}`}>
                {copy.patternLabel}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'any', label: copy.patterns.any, span: true },
                    { id: 'palindrome', label: copy.patterns.palindrome },
                    { id: 'cvcvc', label: copy.patterns.cvcvc },
                    { id: 'doubles', label: copy.patterns.doubles },
                    { id: 'rare_free', label: copy.patterns.rare_free },
                  ] as const
                ).map((opt) => {
                  const active = pf.pattern === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onApplyFilterPatch({ pattern: opt.id })}
                      className={`ios-btn min-h-[44px] px-3.5 text-xs font-semibold text-left truncate ${
                        'span' in opt && opt.span ? 'col-span-2' : ''
                      } ${active ? activeBtnCls : subBtnCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* iOS Control Center Glass Toggles */}
            <div className="grid grid-cols-2 gap-2.5">
              <ControlCenterTile
                isDark={isDark}
                active={Boolean(eff.wordsOnly)}
                icon={<Type className="w-4 h-4" />}
                label={copy.wordsOnlyLabel}
                stateLabel={eff.wordsOnly ? copy.on : copy.off}
                onClick={() =>
                  onApplyFilterPatch({ wordsOnly: !eff.wordsOnly })
                }
              />
              <ControlCenterTile
                isDark={isDark}
                active={Boolean(pf.notifyOnFind)}
                icon={
                  pf.notifyOnFind ? (
                    <Bell className="w-4 h-4" />
                  ) : (
                    <BellOff className="w-4 h-4" />
                  )
                }
                label={copy.pushesLabel}
                stateLabel={pf.notifyOnFind ? copy.on : copy.off}
                onClick={() =>
                  onApplyFilterPatch({ notifyOnFind: !pf.notifyOnFind })
                }
              />
            </div>

            {/* Smart Mask & Prefix */}
            <div className={`pt-3 border-t space-y-3 ${subtleBorder}`}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onApplyFilterPatch({ mask: maskInput });
                }}
                noValidate
                className="space-y-2"
              >
                <div className="flex items-center gap-2">
                  <label htmlFor="miniapp-mask" className="sr-only">
                    {copy.maskBtn}
                  </label>
                  <PrefixedGlassInput
                    id="miniapp-mask"
                    maxLength={8}
                    value={maskInput}
                    onChange={onChangeMaskInput}
                    placeholder={copy.maskPlaceholder}
                    ariaLabel={copy.maskBtn}
                    prefix="@"
                    inputCls={inputCls}
                    isDark={isDark}
                    clearLabel={copy.maskClear}
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(pendingActions?.has('filter'))}
                    className={`ios-btn px-4 min-h-[44px] text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${subBtnCls}`}
                  >
                    {copy.maskBtn}
                  </button>
                </div>
                {maskError && (
                  <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                    {maskError}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {['***io', '***ex', '***lux', '*oo**'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onChangeMaskInput(preset);
                        onApplyFilterPatch({ mask: preset });
                      }}
                      className={`ios-pill ios-btn px-3.5 min-h-[44px] text-xs font-mono font-semibold ${
                        pf.mask === preset ? activeBtnCls : subBtnCls
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  {pf.mask && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeMaskInput('');
                        onApplyFilterPatch({ mask: '' });
                      }}
                      className={`ios-pill ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${dangerBtnCls}`}
                    >
                      {copy.maskClear}
                    </button>
                  )}
                </div>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onApplyFilterPatch({ prefix: prefixInput });
                }}
                noValidate
                className="space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <label htmlFor="miniapp-prefix" className="sr-only">
                    {copy.prefixBtn}
                  </label>
                  <PrefixedGlassInput
                    id="miniapp-prefix"
                    maxLength={8}
                    value={prefixInput}
                    onChange={onChangePrefixInput}
                    placeholder={copy.prefixPlaceholder}
                    ariaLabel={copy.prefixBtn}
                    prefix="@"
                    inputCls={inputCls}
                    isDark={isDark}
                    clearLabel={copy.maskClear}
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(pendingActions?.has('filter'))}
                    className={`ios-btn px-4 min-h-[44px] text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${subBtnCls}`}
                  >
                    {copy.prefixBtn}
                  </button>
                </div>
                {prefixError && (
                  <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                    {prefixError}
                  </p>
                )}
              </form>
            </div>
          </SpotlightSurface>
        </div>

        {/* Right Column: Instant Inspector + Sniper Radar + Referral */}
        <div className="lg:col-span-6 space-y-4">
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
            }
            className={`p-5 space-y-3.5 ${cardCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="ios-title text-base font-bold flex items-center gap-2">
                <Search className={`w-4 h-4 ${accentTextCls}`} />
                {copy.singleCheckTitle}
              </h2>
            </div>

            <form onSubmit={onCheckOne} noValidate className="space-y-1.5">
              <div className="flex items-center gap-2">
                <label htmlFor="miniapp-check-word" className="sr-only">
                  {copy.singleCheckPlaceholder}
                </label>
                <PrefixedGlassInput
                  id="miniapp-check-word"
                  maxLength={32}
                  value={checkWord}
                  onChange={onChangeCheckWord}
                  placeholder={copy.singleCheckPlaceholder}
                  ariaLabel={copy.singleCheckPlaceholder}
                  prefix="@"
                  inputCls={inputCls}
                  isDark={isDark}
                  clearLabel={copy.maskClear}
                  className="flex-1 min-w-0"
                />
                <button
                  type="submit"
                  disabled={busy || !canSearch}
                  className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                >
                  <Search className="w-4 h-4" />
                  {copy.singleCheckBtn}
                </button>
              </div>
              {checkError && (
                <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                  {checkError}
                </p>
              )}
            </form>

            {checkedCard && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-4 rounded-[18px] space-y-3 ${titaniumCls}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-base sm:text-lg">
                    @{checkedCard.username}
                  </span>
                  <span className={`font-mono text-sm font-bold tabular-nums ${accentTextCls}`}>
                    ≈ {checkedCard.ton} TON
                  </span>
                </div>
                <p className={`text-xs leading-relaxed ${mutedCls}`}>
                  {checkedCard.note}
                </p>
                {checkedCard.status === 'free' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(pendingActions?.has(`save:${checkedCard.username}`))}
                      onClick={() => onSave(checkedCard.username)}
                      className={`ios-btn flex-1 min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50 ${positiveBtnCls}`}
                    >
                      {copy.saveBtn}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(pendingActions?.has(`lock:${checkedCard.username}`))}
                      onClick={() => onLock(checkedCard.username)}
                      className={`ios-btn inline-flex items-center gap-1 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 ${dangerBtnCls}`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {copy.lockTgBtn}
                    </button>
                    <a
                      href={`https://t.me/${checkedCard.username}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`ios-btn min-h-[44px] inline-flex items-center px-3.5 text-xs font-semibold ${subBtnCls}`}
                    >
                      t.me
                    </a>
                  </div>
                ) : (
                  (checkedCard.status === 'taken' ||
                    checkedCard.status === 'fragment') && (
                    <button
                      type="button"
                      disabled={busy || Boolean(pendingActions?.has(`watch:add:${checkedCard.username}`))}
                      onClick={() => onAddWatch(checkedCard.username)}
                      className={`ios-btn w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 ${primaryBtnCls}`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {copy.watchBtn}: @{checkedCard.username}
                    </button>
                  )
                )}
              </motion.div>
            )}
          </SpotlightSurface>

          {/* Sniper Watchlist */}
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
            }
            className={`p-5 space-y-3.5 ${cardCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="ios-title text-base font-bold flex items-center gap-2">
                <Crosshair className="w-4 h-4" style={{ color: accentHex }} />
                {copy.sniperTitle} ({(state.watchlist || []).length})
              </h2>
              <button
                type="button"
                disabled={busy || (state.watchlist || []).length === 0}
                onClick={onCheckWatchAll}
                className={`ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${subBtnCls}`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {copy.sniperCheckBtn}
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAddWatch(watchInput.trim());
              }}
              noValidate
              className="space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <label htmlFor="miniapp-watch-input" className="sr-only">
                  {copy.sniperPlaceholder}
                </label>
                <PrefixedGlassInput
                  id="miniapp-watch-input"
                  maxLength={32}
                  value={watchInput}
                  onChange={onChangeWatchInput}
                  placeholder={copy.sniperPlaceholder}
                  ariaLabel={copy.sniperPlaceholder}
                  prefix="@"
                  inputCls={inputCls}
                  isDark={isDark}
                  clearLabel={copy.maskClear}
                  className="flex-1 min-w-0"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className={`ios-btn px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                >
                  {copy.sniperWatchBtn}
                </button>
              </div>
              {watchError && (
                <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                  {watchError}
                </p>
              )}
            </form>

            {state.watchlist && state.watchlist.length > 0 && (
              <div className={`divide-y ${dividerCls}`}>
                {state.watchlist.map((w) => (
                  <div
                    key={w.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">@{w.username}</span>
                      <span className={mutedCls}>
                        ·{' '}
                        {w.lastStatus === 'free'
                          ? copy.statusFree
                          : w.lastStatus === 'fragment'
                            ? copy.statusFragment
                            : w.lastStatus === 'locked'
                              ? copy.statusLocked
                              : w.lastStatus === 'taken'
                                ? copy.statusTaken
                                : copy.statusWait}
                      </span>
                      {typeof w.lastPriceTon === 'number' && (
                        <span className={`font-mono font-semibold tabular-nums ${positiveTextCls}`}>
                          · {w.lastPriceTon} TON
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(pendingActions?.has(`watch:del:${w.username}`))}
                      onClick={() => onRemoveWatch(w.username)}
                      aria-label={`Remove @${w.username}`}
                      className={`ios-btn w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center disabled:opacity-50 ${mutedCls} hover:text-rose-500`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SpotlightSurface>

          {/* Referral Card */}
          {state.referral && (
            <SpotlightSurface
              spotlightColor={
                isDark ? 'rgba(48, 209, 88, 0.14)' : 'rgba(16, 185, 129, 0.09)'
              }
              className={`p-5 space-y-2.5 ${cardCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="ios-title text-base font-bold flex items-center gap-2">
                  <Users className={`w-4 h-4 ${positiveTextCls}`} />
                  {copy.referralTitle} (+{state.referral.bonusDays} {copy.daysUnit})
                </h2>
                <span className={`text-xs font-mono font-semibold tabular-nums ${positiveTextCls}`}>
                  {state.referral.count} {copy.referralInvites} · +
                  {state.referral.daysEarned} {copy.daysUnit}
                </span>
              </div>
              <p className={`text-xs ${mutedCls}`}>
                {copy.referralSub.replace(
                  '{days}',
                  String(state.referral.bonusDays),
                )}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Referral link"
                  value={state.referral.link}
                  className={`ios-btn flex-1 min-w-0 text-xs font-mono px-3.5 min-h-[44px] border ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('light');
                    onCopyReferral();
                  }}
                  className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                >
                  {copiedRef ? (
                    <>
                      <Check className={`w-3.5 h-3.5 ${positiveTextCls}`} />
                      {copy.copiedBtn}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {copy.copyBtn}
                    </>
                  )}
                </button>
              </div>
            </SpotlightSurface>
          )}
        </div>
      </div>
    </div>
  );
}
