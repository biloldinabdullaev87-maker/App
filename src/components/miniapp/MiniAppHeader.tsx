import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Bell, Globe, Moon, Search, Sun } from 'lucide-react';
import type { MiniAppState } from '../../api';
import type { BotLang } from '../../bot/types';
import { MP_EASE } from '../ui/motionPrimitives';
import type { getMiniAppCopy } from './miniAppCopy';
import type { MiniAppThemeTokens } from './miniAppTheme';
import { triggerTelegramHaptic } from './telegramSdk';

interface MiniAppHeaderProps {
  state: MiniAppState;
  displayFullName: string;
  greeting: string;
  avatarUrl?: string;
  lang: BotLang;
  copy: ReturnType<typeof getMiniAppCopy>;
  tokens: MiniAppThemeTokens;
  alertCount: number;
  previewUserId: string;
  onChangePreviewUser: (id: string) => void;
  onExitPreview?: () => void;
  onOpenNotifications: () => void;
  onOpenSpotlight: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}

export function MiniAppHeader({
  state,
  displayFullName,
  greeting,
  avatarUrl,
  lang,
  copy,
  tokens,
  alertCount,
  previewUserId,
  onChangePreviewUser,
  onExitPreview,
  onOpenNotifications,
  onOpenSpotlight,
  onToggleLanguage,
  onToggleTheme,
}: MiniAppHeaderProps) {
  const { isDark, cardCls, mutedCls, inputCls, subBtnCls, accentTextCls, accentHex } =
    tokens;
  const avatarInitials = displayFullName.slice(0, 2).toUpperCase();
  const prefersReduced = useReducedMotion();

  return (
    <div className="space-y-2">
      {/* Compact Preview switcher outside Telegram */}
      {!state.verifiedTelegram && (
        <div
          className={`px-3 py-1.5 flex items-center justify-between gap-2 text-xs rounded-[18px] border ${
            isDark
              ? 'bg-white/[0.05] border-white/[0.12]'
              : 'bg-white/70 border-white/90 shadow-[0_4px_14px_rgba(18,28,64,0.05)]'
          }`}
        >
          {onExitPreview ? (
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                onExitPreview();
              }}
              className={`ios-btn inline-flex items-center gap-1.5 font-semibold px-2.5 min-h-[44px] whitespace-nowrap ${accentTextCls}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {copy.panelBack}
            </button>
          ) : (
            <span className={`font-medium text-xs px-1 ${mutedCls}`}>
              {copy.previewLabel}
            </span>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="miniapp-preview-user" className="sr-only">
              Preview user
            </label>
            <select
              id="miniapp-preview-user"
              value={previewUserId}
              onChange={(e) => onChangePreviewUser(e.target.value)}
              className={`ios-btn text-xs px-3 min-h-[44px] border max-w-[195px] ${inputCls}`}
            >
              {state.previewUsers.map((u) => (
                <option key={u.telegramId} value={u.telegramId}>
                  @{u.username} (
                  {u.role === 'admin'
                    ? copy.adminBadge
                    : u.activeSubscription
                      ? 'PRO'
                      : copy.noSubText}
                  )
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Sculptural Liquid Glass Top Capsule */}
      <header
        className={`relative overflow-hidden px-3 py-2 sm:px-5 sm:py-3 flex items-center justify-between gap-2 ${cardCls}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-70"
        />

        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayFullName}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-cover ring-1 ring-white/35"
              />
            ) : (
              <div
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-[0_6px_16px_rgba(83,109,255,0.32),inset_0_1px_0_rgba(255,255,255,0.45)]"
                style={{
                  background: `linear-gradient(135deg, ${accentHex}, #8B75FF)`,
                }}
              >
                {avatarInitials}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className={`text-[11px] font-medium truncate ${mutedCls}`}>
              {greeting}
            </div>
            <h1 className="ios-title text-sm sm:text-base font-bold leading-tight truncate">
              {displayFullName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="miniapp-notifications-toggle"
            onClick={() => {
              triggerTelegramHaptic('light');
              onOpenNotifications();
            }}
            aria-label={copy.notificationsTitle}
            className={`ios-pill ios-btn inline-flex items-center justify-center min-w-[44px] h-11 px-2.5 gap-1 text-xs font-semibold ${subBtnCls}`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            {alertCount > 0 && (
              <span className={`font-mono text-[11px] font-bold tabular-nums ${accentTextCls}`}>
                {alertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="miniapp-spotlight-toggle"
            onClick={() => {
              triggerTelegramHaptic('light');
              onOpenSpotlight();
            }}
            aria-label="Spotlight Search"
            className={`ios-pill ios-btn inline-flex items-center justify-center min-w-[44px] w-11 h-11 md:w-auto md:px-3.5 gap-1.5 text-xs font-semibold ${subBtnCls}`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <kbd
              aria-hidden="true"
              className="hidden md:inline font-sans text-[11px] font-semibold opacity-75 tracking-normal whitespace-nowrap"
            >
              ⌘ K
            </kbd>
          </button>

          <button
            type="button"
            data-testid="miniapp-lang-toggle"
            onClick={onToggleLanguage}
            aria-label="Switch RU / EN"
            className={`ios-pill ios-btn inline-flex items-center justify-center min-w-[44px] gap-1.5 px-2.5 md:px-3 h-11 text-[11px] font-semibold ${subBtnCls}`}
          >
            <Globe className="hidden md:block w-3.5 h-3.5" />
            {lang.toUpperCase()}
          </button>

          <button
            type="button"
            data-testid="miniapp-theme-toggle"
            onClick={onToggleTheme}
            aria-label={isDark ? copy.themeLight : copy.themeDark}
            className={`ios-pill ios-btn inline-flex items-center justify-center min-w-[44px] w-11 h-11 md:w-auto md:px-3.5 gap-1.5 text-xs font-semibold ${subBtnCls}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, rotate: -40, scale: 0.75 }
                }
                animate={
                  prefersReduced
                    ? { opacity: 1 }
                    : { opacity: 1, rotate: 0, scale: 1 }
                }
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, rotate: 40, scale: 0.75 }
                }
                transition={{ duration: 0.18, ease: MP_EASE }}
                className="inline-flex items-center justify-center"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#F5D98C]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#3447DB]" />
                )}
              </motion.span>
            </AnimatePresence>
            <span className="hidden md:inline">
              {isDark ? copy.themeLight : copy.themeDark}
            </span>
          </button>
        </div>
      </header>
    </div>
  );
}
