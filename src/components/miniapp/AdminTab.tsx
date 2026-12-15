import { Check, Copy, Gift, KeyRound, Megaphone, Send } from 'lucide-react';
import type { MiniAppState } from '../../api';
import type { BroadcastAudience } from '../../bot/types';
import {
  MagneticActionButton,
  PrefixedGlassInput,
  SpotlightSurface,
  triggerTelegramHaptic,
} from './iosMotion';
import type { getMiniAppCopy } from './miniAppCopy';
import type { MiniAppThemeTokens } from './miniAppTheme';

interface AdminTabProps {
  state: MiniAppState;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  busy: boolean;
  adminTarget: string;
  onChangeAdminTarget: (v: string) => void;
  adminDays: string;
  onChangeAdminDays: (v: string) => void;
  adminPlanName: string;
  onChangeAdminPlanName: (v: string) => void;
  adminKeyDays: string;
  onChangeAdminKeyDays: (v: string) => void;
  adminKeyUses: string;
  onChangeAdminKeyUses: (v: string) => void;
  generatedKey: string | null;
  copiedGenerated: boolean;
  adminBroadcastText: string;
  onChangeAdminBroadcastText: (v: string) => void;
  adminBroadcastAud: BroadcastAudience;
  onChangeAdminBroadcastAud: (v: BroadcastAudience) => void;
  grantFormError?: string | null;
  keyFormError?: string | null;
  broadcastFormError?: string | null;
  onGrant: (e: React.FormEvent) => void;
  onBroadcast: (e: React.FormEvent) => void;
  onGenKey: (e: React.FormEvent) => void;
  onCopyGeneratedKey: () => void;
  onQuickGrant: (telegramId: string, days: number, planName?: string) => void;
  onRevoke: (telegramId: string) => void;
}

export function AdminTab({
  state,
  copy,
  tokens,
  busy,
  adminTarget,
  onChangeAdminTarget,
  adminDays,
  onChangeAdminDays,
  adminPlanName,
  onChangeAdminPlanName,
  adminKeyDays,
  onChangeAdminKeyDays,
  adminKeyUses,
  onChangeAdminKeyUses,
  generatedKey,
  copiedGenerated,
  adminBroadcastText,
  onChangeAdminBroadcastText,
  adminBroadcastAud,
  onChangeAdminBroadcastAud,
  grantFormError,
  keyFormError,
  broadcastFormError,
  onGrant,
  onBroadcast,
  onGenKey,
  onCopyGeneratedKey,
  onQuickGrant,
  onRevoke,
}: AdminTabProps) {
  const {
    isDark,
    cardCls,
    titaniumCls,
    mutedCls,
    dividerCls,
    inputCls,
    primaryBtnCls,
    subBtnCls,
    positiveBtnCls,
    dangerBtnCls,
    accentTextCls,
    positiveTextCls,
  } = tokens;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-6 space-y-4">
        <SpotlightSurface
          spotlightColor={
            isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
          }
          className={`p-5 space-y-3.5 ${cardCls}`}
        >
          <h2 className="ios-title text-base font-bold">
            {copy.adminGrantTitle}
          </h2>
          <form onSubmit={onGrant} noValidate className="space-y-3">
            <label htmlFor="miniapp-admin-target" className="sr-only">
              {copy.adminTargetPh}
            </label>
            <PrefixedGlassInput
              id="miniapp-admin-target"
              value={adminTarget}
              onChange={onChangeAdminTarget}
              placeholder={copy.adminTargetPh}
              ariaLabel={copy.adminTargetPh}
              inputCls={inputCls}
              isDark={isDark}
              clearLabel={copy.maskClear}
              className="w-full"
            />
            <div className="flex items-center gap-2">
              <input
                id="miniapp-admin-days"
                type="number"
                min="1"
                max="36500"
                aria-label={copy.adminDaysPh}
                value={adminDays}
                onChange={(e) => onChangeAdminDays(e.target.value)}
                placeholder={copy.adminDaysPh}
                className={`ios-btn w-24 shrink-0 text-sm font-mono tabular-nums px-3 min-h-[44px] border ${inputCls}`}
              />
              <input
                id="miniapp-admin-plan"
                type="text"
                aria-label={copy.adminPlanPh}
                value={adminPlanName}
                onChange={(e) => onChangeAdminPlanName(e.target.value)}
                placeholder={copy.adminPlanPh}
                className={`ios-btn flex-1 min-w-0 text-sm px-3.5 min-h-[44px] border ${inputCls}`}
              />
            </div>
            {grantFormError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                {grantFormError}
              </p>
            )}
            <div className={`p-1.5 rounded-[16px] flex flex-wrap gap-1.5 ${titaniumCls}`}>
              {[
                { label: `1 ${copy.daysUnit}`, d: '1', name: 'Тест · 1 день' },
                { label: `7 ${copy.daysUnit}`, d: '7', name: 'Подписка · 1 неделя' },
                { label: `30 ${copy.daysUnit}`, d: '30', name: 'Подписка · 1 месяц' },
                { label: copy.foreverLabel, d: '3650', name: 'Безлимит (навсегда)' },
              ].map((p) => (
                <button
                  key={p.d}
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('light');
                    onChangeAdminDays(p.d);
                    onChangeAdminPlanName(p.name);
                  }}
                  className={`ios-pill ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <MagneticActionButton
              sheen
              type="submit"
              disabled={busy}
              className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 text-sm font-semibold disabled:opacity-50 ${primaryBtnCls}`}
            >
              <Gift className="w-4 h-4" />
              {copy.grantBtn}
            </MagneticActionButton>
          </form>
        </SpotlightSurface>

        <SpotlightSurface
          spotlightColor={
            isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
          }
          className={`p-5 space-y-3.5 ${cardCls}`}
        >
          <h2 className="ios-title text-base font-bold flex items-center gap-2">
            <Megaphone className={`w-4 h-4 ${accentTextCls}`} />
            {copy.broadcastTitle}
          </h2>
          <form onSubmit={onBroadcast} noValidate className="space-y-2.5">
            <textarea
              id="miniapp-admin-broadcast"
              rows={2}
              aria-label={copy.broadcastTitle}
              value={adminBroadcastText}
              onChange={(e) => onChangeAdminBroadcastText(e.target.value)}
              placeholder={copy.broadcastPh}
              className={`ios-btn w-full text-sm p-3.5 border ${inputCls}`}
            />
            {broadcastFormError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                {broadcastFormError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <select
                aria-label="Broadcast audience"
                value={adminBroadcastAud}
                onChange={(e) =>
                  onChangeAdminBroadcastAud(e.target.value as BroadcastAudience)
                }
                className={`ios-btn flex-1 min-w-0 text-xs px-3 min-h-[44px] border ${inputCls}`}
              >
                <option value="all">{copy.audAll}</option>
                <option value="subscribed">{copy.audSub}</option>
                <option value="unsubscribed">{copy.audUnsub}</option>
              </select>
              <MagneticActionButton
                type="submit"
                disabled={busy}
                className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
              >
                <Send className="w-3.5 h-3.5" />
                {copy.sendBtn}
              </MagneticActionButton>
            </div>
          </form>
        </SpotlightSurface>
      </div>

      <div className="lg:col-span-6 space-y-4">
        <SpotlightSurface
          spotlightColor={
            isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
          }
          className={`p-5 space-y-3.5 ${cardCls}`}
        >
          <h2 className="ios-title text-base font-bold">{copy.genKeyTitle}</h2>
          <form onSubmit={onGenKey} noValidate className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                id="miniapp-admin-key-days"
                type="number"
                min="1"
                max="36500"
                aria-label={copy.adminDaysPh}
                value={adminKeyDays}
                onChange={(e) => onChangeAdminKeyDays(e.target.value)}
                className={`ios-btn w-20 text-sm font-mono tabular-nums px-3 min-h-[44px] border ${inputCls}`}
              />
              <input
                id="miniapp-admin-key-uses"
                type="number"
                min="1"
                max="10000"
                aria-label="Uses"
                value={adminKeyUses}
                onChange={(e) => onChangeAdminKeyUses(e.target.value)}
                className={`ios-btn w-16 text-sm font-mono tabular-nums px-3 min-h-[44px] border ${inputCls}`}
              />
              <MagneticActionButton
                type="submit"
                disabled={busy}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                {copy.genKeyBtn}
              </MagneticActionButton>
            </div>
            {keyFormError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-400 px-1">
                {keyFormError}
              </p>
            )}
          </form>

          {generatedKey && (
            <div
              className={`flex items-center justify-between gap-2 rounded-[16px] px-3.5 py-2 ${titaniumCls}`}
            >
              <span className="font-mono text-xs font-bold truncate">
                {generatedKey}
              </span>
              <button
                type="button"
                aria-label="Copy key"
                onClick={onCopyGeneratedKey}
                className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center shrink-0"
              >
                {copiedGenerated ? (
                  <Check className={`w-4 h-4 ${positiveTextCls}`} />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
        </SpotlightSurface>

        {state.adminUsers && state.adminUsers.length > 0 && (
          <SpotlightSurface
            spotlightColor={
              isDark ? 'rgba(130, 148, 255, 0.14)' : 'rgba(67, 91, 255, 0.09)'
            }
            className={`divide-y ${dividerCls} ${cardCls}`}
          >
            <div className="px-5 py-3.5 text-xs font-bold">
              {copy.usersTitle} ({state.adminUsers.length})
            </div>
            {state.adminUsers.map((u) => (
              <div key={u.telegramId} className="p-4 sm:px-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold truncate">
                    @{u.username}
                  </span>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap tabular-nums ${
                      u.activeSubscription ? positiveTextCls : mutedCls
                    }`}
                  >
                    {u.role === 'admin'
                      ? copy.adminBadge
                      : u.activeSubscription
                        ? `${u.remainingDays} ${copy.daysUnit}`
                        : copy.noSubText}
                  </span>
                </div>
                {u.role !== 'admin' && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onQuickGrant(u.telegramId, 7, 'Подписка · 1 неделя')
                      }
                      className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
                    >
                      +7 {copy.daysUnit}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onQuickGrant(u.telegramId, 30, 'Подписка · 1 месяц')
                      }
                      className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${subBtnCls}`}
                    >
                      +30 {copy.daysUnit}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onQuickGrant(u.telegramId, 3650, 'Безлимит (навсегда)')
                      }
                      className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${positiveBtnCls}`}
                    >
                      {copy.foreverLabel}
                    </button>
                    {u.activeSubscription && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRevoke(u.telegramId)}
                        className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold ${dangerBtnCls}`}
                      >
                        {copy.revokeBtn}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </SpotlightSurface>
        )}
      </div>
    </div>
  );
}
