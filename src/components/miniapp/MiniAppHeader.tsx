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
  const { isDark, cardCls, mutedCls, inputCls, subBtnCls, accentHex } = tokens;
  const avatarInitials = displayFullName.slice(0, 2).toUpperCase();
  const prefersReduced = useReducedMotion();

  return (
    <div className="space-y-2">
      {/* Compact Preview switcher outside Telegram */}
      {!state.verifiedTelegram && (
        <div
          className={`px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs rounded-[18px] border backdrop-blur-2xl ${
            isDark
              ? 'bg-white/[0.05] border-white/[0.12]'
              : 'bg-white/60 border-white/80 shadow-[0_6px_18px_rgba(18,28,64,0.05)]'
          }`}
        >
          {onExitPreview ? (
            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('light');
                onExitPreview();
              }}
              className="ios-btn inline-flex items-center gap-1.5 font-semibold px-2.5 min-h-[36px] text-[#536DFF] whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {copy.panelBack}
            </button>
          ) : (
            <span className={`font-medium text-[11px] ${mutedCls}`}>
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
              className={`ios-btn text-xs px-2.5 min-h-[34px] border max-w-[205px] ${inputCls}`}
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
        className={`relative overflow-hidden px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-2.5 ${cardCls}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-70"
        />

        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayFullName}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover ring-1 ring-white/35"
              />
            ) : (
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-[0_6px_18px_rgba(83,109,255,0.35),inset_0_1px_0_rgba(255,255,255,0.45)]"
                style={{
                  background: `linear-gradient(135deg, ${accentHex}, #8B75FF)`,
                }}
              >
                {avatarInitials}
              </div>
            )}
          </div>

          <div className="min-w-[84px]">
            <div className={`text-[11px] font-medium truncate ${mutedCls}`}>
              {greeting}
            </div>
            <h1 className="ios-title text-sm sm:text-base font-bold leading-tight truncate">
              {displayFullName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="miniapp-notifications-toggle"
            onClick={() => {
              triggerTelegramHaptic('light');
              onOpenNotifications();
            }}
            aria-label={copy.notificationsTitle}
            className={`ios-pill ios-btn inline-flex items-center justify-center min-w-[40px] h-10 md:h-11 px-2.5 gap-1.5 text-[11px] font-semibold ${subBtnCls}`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            {alertCount > 0 && (
              <span className="font-mono text-[11px] font-bold tabular-nums text-[#536DFF]">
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
            className={`ios-pill ios-btn inline-flex items-center justify-center w-10 h-10 md:w-auto md:h-11 md:px-3.5 gap-1.5 text-[11px] font-semibold ${subBtnCls}`}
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
            className={`ios-pill ios-btn inline-flex items-center justify-center gap-1.5 px-2.5 md:px-3 h-10 md:h-11 text-[11px] font-semibold ${subBtnCls}`}
          >
            <Globe className="hidden md:block w-3.5 h-3.5" />
            {lang.toUpperCase()}
          </button>

          <button
            type="button"
            data-testid="miniapp-theme-toggle"
            onClick={onToggleTheme}
            aria-label={isDark ? copy.themeLight : copy.themeDark}
            className={`ios-pill ios-btn inline-flex items-center justify-center w-10 h-10 md:w-auto md:h-11 md:px-3.5 gap-1.5 text-[11px] font-semibold ${subBtnCls}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, rotate: -45, scale: 0.7 }
                }
                animate={
                  prefersReduced
                    ? { opacity: 1 }
                    : { opacity: 1, rotate: 0, scale: 1 }
                }
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, rotate: 45, scale: 0.7 }
                }
                transition={{ duration: 0.2, ease: MP_EASE }}
                className="inline-flex items-center justify-center"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#F5D98C]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#435BFF]" />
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
