import {
  Bell,
  Bookmark,
  Copy,
  Crosshair,
  ExternalLink,
  KeyRound,
  Star,
} from 'lucide-react';
import type { BotLang, TariffPlan } from '../../bot/types';
import { computePlanUsdt, type RealAlertItem } from './dashboardMetrics';
import {
  BorderBeam,
  BottomSheet,
  FragmentSparkline,
  MagneticActionButton,
  triggerTelegramHaptic,
} from './iosMotion';
import type { getMiniAppCopy } from './miniAppCopy';
import type {
  MiniAppThemeTokens,
  MiniTab,
  SheetLotPayload,
} from './miniAppTheme';

export function SubscriptionCardsBlock({
  tariffsList,
  copy,
  tokens,
  busy,
  pendingCrypto,
  keyCode,
  keyError,
  onChangeKeyCode,
  onPayStars,
  onPayCrypto,
  onConfirmCrypto,
  onActivateKey,
}: {
  tariffsList: TariffPlan[];
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  busy: boolean;
  pendingCrypto: {
    invoiceId: string;
    payUrl: string;
    amountUsdt: number;
    previewMode: boolean;
    planName: string;
  } | null;
  keyCode: string;
  keyError?: string | null;
  onChangeKeyCode: (val: string) => void;
  onPayStars: (plan?: TariffPlan) => void;
  onPayCrypto: (plan: TariffPlan) => void;
  onConfirmCrypto: (forceSimulatedPaid: boolean) => void;
  onActivateKey: (e: React.FormEvent) => void;
}) {
  const { isDark, subtleBorder, inputCls, primaryBtnCls, subBtnCls } = tokens;

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {tariffsList.map((plan) => {
          const isPopular = plan.durationDays >= 30;
          const usdtVal = computePlanUsdt(plan);
          return (
            <div
              key={plan.id}
              className={`rounded-[22px] p-4 border transition-colors ${
                isPopular
                  ? isDark
                    ? 'bg-white/[0.11] border-[#7086FF]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                    : 'bg-white/85 border-[#435BFF]/30 shadow-[0_8px_24px_rgba(67,91,255,0.08)]'
                  : isDark
                    ? 'bg-white/[0.05] border-white/[0.12]'
                    : 'bg-white/65 border-black/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="text-sm font-semibold truncate">{plan.name}</div>
                <span
                  className={`text-[11px] font-mono font-semibold tabular-nums ${
                    isDark ? 'text-white/75' : 'text-black/70'
                  }`}
                >
                  {plan.durationDays} {copy.daysUnit}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPayStars(plan)}
                  className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${subBtnCls}`}
                >
                  <Star className="w-3.5 h-3.5 text-[#F5D98C] fill-[#F5D98C]" />
                  {plan.starsPrice} {copy.payStarsSuffix}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPayCrypto(plan)}
                  className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                >
                  {usdtVal} USDT
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {pendingCrypto && (
        <div
          className={`p-3.5 rounded-[18px] border space-y-2.5 ${
            isDark
              ? 'bg-[#536DFF]/18 border-[#7086FF]/40'
              : 'bg-indigo-50/90 border-indigo-200'
          }`}
        >
          <div className="text-xs font-semibold">
            @CryptoBot · {pendingCrypto.amountUsdt} USDT ({pendingCrypto.planName})
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingCrypto.payUrl ? (
              <a
                href={pendingCrypto.payUrl}
                target="_blank"
                rel="noreferrer"
                className={`ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold ${primaryBtnCls}`}
              >
                {copy.cryptoOpenBot}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onConfirmCrypto(true)}
                className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold disabled:opacity-50 ${primaryBtnCls}`}
              >
                {copy.cryptoTestPay} ({pendingCrypto.amountUsdt} USDT)
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onConfirmCrypto(false)}
              className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
            >
              {copy.cryptoCheckPay}
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={onActivateKey}
        noValidate
        className={`pt-3 border-t space-y-1.5 ${subtleBorder}`}
      >
        <div className="flex items-center gap-2">
          <label htmlFor="miniapp-key-input" className="sr-only">
            {copy.keyPlaceholder}
          </label>
          <input
            id="miniapp-key-input"
            type="text"
            value={keyCode}
            aria-invalid={Boolean(keyError)}
            onChange={(e) => onChangeKeyCode(e.target.value)}
            placeholder={copy.keyPlaceholder}
            className={`ios-btn flex-1 min-w-0 text-xs font-mono uppercase px-3.5 min-h-[44px] border ${
              keyError ? 'border-rose-400/70' : ''
            } ${inputCls}`}
          />
          <button
            type="submit"
            disabled={busy}
            aria-label={copy.keyActivateBtn}
            className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${subBtnCls}`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            {copy.keyActivateBtn}
          </button>
        </div>
        {keyError && (
          <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
            {keyError}
          </p>
        )}
      </form>
    </div>
  );
}

export function NotificationsSheet({
  open,
  onClose,
  alerts,
  lang,
  copy,
  tokens,
  onJumpTab,
}: {
  open: boolean;
  onClose: () => void;
  alerts: RealAlertItem[];
  lang: BotLang;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  onJumpTab: (tab: MiniTab) => void;
}) {
  const { isDark, mutedCls, subBtnCls } = tokens;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={copy.notificationsTitle}
      subtitle={copy.notificationsSub}
      isDark={isDark}
    >
      {alerts.length === 0 ? (
        <div className="py-10 text-center space-y-2.5">
          <div
            className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
              isDark ? 'bg-white/[0.08] text-white/45' : 'bg-black/[0.05] text-black/45'
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>
          <p className={`text-xs max-w-xs mx-auto ${mutedCls}`}>
            {copy.notificationsEmpty}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-3.5 rounded-[18px] border flex items-center justify-between gap-3 ${
                isDark
                  ? 'bg-white/[0.06] border-white/[0.12]'
                  : 'bg-black/[0.03] border-black/[0.08]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {lang === 'en' ? alert.titleEn : alert.titleRu}
                </div>
                <div className={`text-[11px] font-mono mt-0.5 ${mutedCls}`}>
                  {lang === 'en' ? alert.detailEn : alert.detailRu}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerTelegramHaptic('light');
                  onClose();
                  onJumpTab(alert.kind === 'bid_drop' ? 'bids' : 'search');
                }}
                className={`ios-btn shrink-0 px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
              >
                {copy.openLink}
              </button>
            </div>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}

export function LotDetailSheet({
  detailLot,
  onClose,
  copy,
  tokens,
  copiedGem,
  onSave,
  onCopy,
  onWatch,
}: {
  detailLot: SheetLotPayload | null;
  onClose: () => void;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  copiedGem: string | null;
  onSave: (username: string) => void;
  onCopy: (username: string) => void;
  onWatch: (username: string) => void;
}) {
  const { isDark, titaniumCls, mutedCls, primaryBtnCls, subBtnCls, positiveTextCls } =
    tokens;

  return (
    <BottomSheet
      open={detailLot !== null}
      onClose={onClose}
      title={
        detailLot
          ? `@${detailLot.kind === 'gem' ? detailLot.username : detailLot.tracker.username}`
          : ''
      }
      subtitle={copy.sheetLotSub}
      isDark={isDark}
    >
      {detailLot && (
        <div className="space-y-4">
          {detailLot.kind === 'gem' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${mutedCls}`}>
                  {detailLot.isWord ? copy.realWordTag : copy.brandTag} ·{' '}
                  {detailLot.username.length} {copy.lettersWord}
                </span>
                <span className="font-mono text-lg font-bold tabular-nums">
                  ≈ {detailLot.ton} TON
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                {detailLot.note}
              </p>
              {detailLot.tracker && detailLot.tracker.history.length > 0 && (
                <div className={`p-3.5 rounded-[18px] space-y-2 ${titaniumCls}`}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>
                      {copy.similarLabel}: @{detailLot.tracker.username}
                    </span>
                    <span className="font-mono tabular-nums">
                      {detailLot.tracker.currentPriceTon} TON
                    </span>
                  </div>
                  <FragmentSparkline
                    history={detailLot.tracker.history}
                    isDark={isDark}
                    dropPercent={detailLot.tracker.dropPercent}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSave(detailLot.username);
                    onClose();
                  }}
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${primaryBtnCls}`}
                >
                  <Bookmark className="w-4 h-4" />
                  {copy.saveBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onCopy(detailLot.username)}
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                >
                  <Copy className="w-4 h-4" />
                  {copiedGem === detailLot.username ? copy.copiedBtn : copy.copyBtn}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://t.me/${detailLot.username}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                >
                  t.me
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={`https://fragment.com/username/${detailLot.username}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                >
                  {copy.openFragment}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${mutedCls}`}>
                  {copy.minFloorLabel}: {detailLot.tracker.minPriceTon ?? '—'} TON
                </span>
                <div className="flex items-center gap-2">
                  {detailLot.tracker.dropPercent > 0 && (
                    <span className={`font-mono text-xs font-bold tabular-nums ${positiveTextCls}`}>
                      -{detailLot.tracker.dropPercent}%
                    </span>
                  )}
                  <span className="font-mono text-lg font-bold tabular-nums">
                    {detailLot.tracker.currentPriceTon ?? '—'} TON
                  </span>
                </div>
              </div>
              <div className={`p-3.5 rounded-[18px] ${titaniumCls}`}>
                <FragmentSparkline
                  history={detailLot.tracker.history}
                  isDark={isDark}
                  dropPercent={detailLot.tracker.dropPercent}
                />
              </div>
              {detailLot.tracker.similarHandles.length > 0 && (
                <p className={`text-xs font-mono ${mutedCls}`}>
                  {copy.similarLabel}:{' '}
                  {detailLot.tracker.similarHandles.map((s) => `@${s}`).join(' · ')}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onWatch(detailLot.tracker.username);
                    onClose();
                  }}
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${primaryBtnCls}`}
                >
                  <Crosshair className="w-4 h-4" />
                  {copy.watchBtn}
                </button>
                <a
                  href={`https://fragment.com/username/${detailLot.tracker.username}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                >
                  {copy.openFragment}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

export function StoriesSheet({
  storiesCard,
  onClose,
  onCopiedNotice,
  copy,
  tokens,
}: {
  storiesCard: { username: string; ton: number; note: string } | null;
  onClose: () => void;
  onCopiedNotice: (msg: string) => void;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
}) {
  const { isDark, primaryBtnCls } = tokens;

  return (
    <BottomSheet
      open={storiesCard !== null}
      onClose={onClose}
      title={copy.storiesBtn}
      subtitle="Gem Hunter · Telegram Stories"
      isDark={isDark}
    >
      {storiesCard && (
        <div className="space-y-4">
          <div
            className="p-6 rounded-[24px] text-white text-center space-y-4 shadow-2xl relative overflow-hidden"
            style={{
              background:
                'linear-gradient(135deg, #0E1224 0%, #435BFF 55%, #7965FF 100%)',
            }}
          >
            <BorderBeam colorFrom="#F5D98C" colorTo="#A99BFF" duration={9} />
            <div className="relative z-10 space-y-2">
              <div className="text-[11px] font-mono font-semibold text-white/80">
                Gem Hunter · Verified
              </div>
              <div className="font-mono text-2xl font-black tracking-tight">
                @{storiesCard.username}
              </div>
              <div className="text-sm font-bold text-[#F5D98C] tabular-nums">
                ≈ {storiesCard.ton} TON
              </div>
              <p className="text-xs text-white/85 max-w-xs mx-auto">
                {storiesCard.note}
              </p>
            </div>
            <div className="relative z-10 pt-2.5 border-t border-white/20 text-[11px] font-mono text-white/90">
              t.me/Rareusersfindbot
            </div>
          </div>

          <MagneticActionButton
            sheen
            onClick={() => {
              triggerTelegramHaptic('success');
              void navigator.clipboard?.writeText(
                `Gem @${storiesCard.username} (≈ ${storiesCard.ton} TON) · t.me/Rareusersfindbot`,
              );
              onCopiedNotice('Card copied for Telegram Stories!');
              onClose();
            }}
            className={`w-full min-h-[48px] text-xs font-semibold ${primaryBtnCls}`}
          >
            {copy.copyBtn} · Stories Card
          </MagneticActionButton>
        </div>
      )}
    </BottomSheet>
  );
}
