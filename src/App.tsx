import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Database,
  Download,
  KeyRound,
  MessageSquareCode,
  Moon,
  Settings2,
  Smartphone,
  Sun,
  Users,
} from 'lucide-react';
import {
  extractApiErrorMessage,
  fetchBotState,
  isAbortError,
  type TelegramStatus,
} from './api';
import type { BotStoreData } from './bot/types';
import { MiniAppView } from './components/MiniAppView';
import { OverviewAndSimulator } from './components/OverviewAndSimulator';
import { PackManager } from './components/PackManager';
import { TariffsAndKeys } from './components/TariffsAndKeys';
import { TextsAndDeploy } from './components/TextsAndDeploy';
import { UsersManager } from './components/UsersManager';
import {
  LiquidAmbientCanvas,
  LiquidGlassFilterDefs,
  MP_EASE,
  MP_SPRING,
  MagneticActionButton,
  SpotlightSurface,
  useGlassPerformanceTier,
} from './components/ui/motionPrimitives';
import {
  SmoothScrollProvider,
  useSmoothScroll,
} from './components/ui/SmoothScrollProvider';
import { useToast } from './components/ui/ToastProvider';
import { formatTabHash, parseTabFromHash } from './utils/reliability';
import { useViewportKeyboard } from './utils/useViewportKeyboard';

type TabId = 'overview' | 'pack' | 'tariffs' | 'users' | 'settings';

const PANEL_TABS: readonly TabId[] = ['overview', 'pack', 'tariffs', 'users', 'settings'];
const THEME_STORAGE_KEY = 'gem_hunter_miniapp_theme';

const NAV_ITEMS: {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: typeof MessageSquareCode;
}[] = [
  { id: 'overview', label: 'Симулятор и обзор', shortLabel: 'Чат', icon: MessageSquareCode },
  { id: 'pack', label: 'Пачка юзов', shortLabel: 'Пачка', icon: Database },
  { id: 'tariffs', label: 'Тарифы и ключи', shortLabel: 'Тарифы', icon: KeyRound },
  { id: 'users', label: 'Пользователи', shortLabel: 'Люди', icon: Users },
  { id: 'settings', label: 'Тексты и запуск', shortLabel: 'Настр.', icon: Settings2 },
];

function checkIsMiniAppUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/miniapp') ||
    window.location.search.includes('miniapp=1') ||
    Boolean(window.Telegram?.WebApp?.initData)
  );
}

export default function App() {
  const [isMiniApp, setIsMiniApp] = useState<boolean>(checkIsMiniAppUrl);
  const [activeTab, setActiveTabState] = useState<TabId>(() => {
    if (typeof window === 'undefined') return 'overview';
    return parseTabFromHash(window.location.hash, PANEL_TABS, 'panel') || 'overview';
  });
  const [store, setStore] = useState<BotStoreData | null>(null);
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const prefersReduced = useReducedMotion();
  const loadAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'dark';
  });
  const isDark = theme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, isDark]);

  const setActiveTab = useCallback((nextTab: TabId, syncHistory = true) => {
    setActiveTabState((prev) => {
      if (prev === nextTab) return prev;
      if (syncHistory && typeof window !== 'undefined') {
        try {
          window.history.pushState(
            { panelTab: nextTab },
            '',
            formatTabHash(nextTab, 'panel'),
          );
        } catch {
          // ignore restricted history
        }
      }
      return nextTab;
    });
  }, []);

  useEffect(() => {
    const onPop = (ev: PopStateEvent) => {
      const nextMini = checkIsMiniAppUrl();
      setIsMiniApp(nextMini);
      if (!nextMini) {
        const fromState = (ev.state as { panelTab?: TabId } | null)?.panelTab;
        const fromHash = parseTabFromHash(window.location.hash, PANEL_TABS, 'panel');
        setActiveTabState(fromState || fromHash || 'overview');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadData = useCallback(async (force = false) => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = ++loadSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const res = await fetchBotState({ force, signal: controller.signal });
      if (seq !== loadSeqRef.current) return;
      setStore(res.store);
      setStatus(res.status);
    } catch (err) {
      if (isAbortError(err) || seq !== loadSeqRef.current) return;
      setError(extractApiErrorMessage(err, 'Не удалось загрузить данные бота'));
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      loadAbortRef.current?.abort();
    };
  }, [loadData]);

  const openMiniApp = useCallback(() => {
    window.history.pushState(null, '', '/?miniapp=1');
    setIsMiniApp(true);
  }, []);

  const exitMiniApp = useCallback(() => {
    window.history.pushState(null, '', `/${formatTabHash(activeTab, 'panel')}`);
    setIsMiniApp(false);
    void loadData(true);
  }, [activeTab, loadData]);

  if (isMiniApp) {
    return (
      <MiniAppView
        onExitPreview={
          window.Telegram?.WebApp?.initData ? undefined : exitMiniApp
        }
      />
    );
  }

  const currentTabTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Обзор';

  return (
    <SmoothScrollProvider>
      <ControlPanelShell
        theme={theme}
        isDark={isDark}
        setTheme={setTheme}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        store={store}
        setStore={setStore}
        status={status}
        setStatus={setStatus}
        loading={loading}
        error={error}
        loadData={loadData}
        openMiniApp={openMiniApp}
        currentTabTitle={currentTabTitle}
        prefersReduced={prefersReduced}
      />
    </SmoothScrollProvider>
  );
}

function ControlPanelShell({
  theme,
  isDark,
  setTheme,
  activeTab,
  setActiveTab,
  store,
  setStore,
  status,
  setStatus,
  loading,
  error,
  loadData,
  openMiniApp,
  currentTabTitle,
  prefersReduced,
}: {
  theme: 'dark' | 'light';
  isDark: boolean;
  setTheme: Dispatch<SetStateAction<'dark' | 'light'>>;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  store: BotStoreData | null;
  setStore: (store: BotStoreData) => void;
  status: TelegramStatus | null;
  setStatus: (status: TelegramStatus) => void;
  loading: boolean;
  error: string | null;
  loadData: (force?: boolean) => Promise<void>;
  openMiniApp: () => void;
  currentTabTitle: string;
  prefersReduced: boolean | null;
}) {
  const { getScrollY, scrollToY } = useSmoothScroll();
  const { isLite } = useGlassPerformanceTier();
  const { showToast } = useToast();
  const { keyboardOpen, isOnline } = useViewportKeyboard();
  const scrollPositionsRef = useRef<Partial<Record<TabId, number>>>({});
  const prevTabRef = useRef<TabId>(activeTab);
  const wasOfflineRef = useRef(false);

  const handleSelectTab = useCallback(
    (nextTab: TabId) => {
      if (nextTab === activeTab) return;
      scrollPositionsRef.current[activeTab] = getScrollY();
      setActiveTab(nextTab);
    },
    [activeTab, getScrollY, setActiveTab],
  );

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      const savedY = scrollPositionsRef.current[activeTab] ?? 0;
      const raf = window.requestAnimationFrame(() => {
        scrollToY(savedY, true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [activeTab, scrollToY]);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      showToast('Соединение потеряно. Ждём восстановления сети…', {
        kind: 'info',
        id: 'panel-offline',
        durationMs: 6000,
      });
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      showToast('Подключение восстановлено, синхронизируем данные…', {
        kind: 'success',
        id: 'panel-online',
      });
      void loadData(true);
    }
  }, [isOnline, loadData, showToast]);

  return (
    <div
      data-theme={theme}
      className={`min-h-screen bg-[#EEF1F8] dark:bg-[#05060B] text-[#111113] dark:text-[#F5F5F7] flex flex-col lg:flex-row overflow-x-hidden relative ${
        isLite ? 'lg-perf-lite' : ''
      }`}
    >
      <LiquidGlassFilterDefs />
      <LiquidAmbientCanvas isDark={isDark} lite={isLite} />

      {/* Desktop Translucent Liquid Glass Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col relative z-20 border-r border-black/[0.07] dark:border-white/[0.12] bg-white/55 dark:bg-[#121422]/52 backdrop-blur-[38px] saturate-[200%]">
        <div className="h-16 px-5 flex items-center border-b border-black/[0.07] dark:border-white/[0.10]">
          <span className="ios-title text-sm font-bold tracking-tight leading-snug line-clamp-2">
            {store?.settings.botName || 'Gem Hunter · PayBot'}
          </span>
        </div>

        <nav aria-label="Основные разделы" className="flex-1 p-3.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id)}
                className={`relative w-full flex items-center gap-3 px-3.5 min-h-[44px] text-sm font-medium rounded-[14px] transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-[#6E6E73] dark:text-white/60 hover:text-[#111113] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="panel-sidebar-pill"
                    transition={MP_SPRING}
                    className="absolute inset-0 -z-10 rounded-[14px] mp-btn-primary"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-black/[0.07] dark:border-white/[0.08] text-xs text-[#6E6E73] dark:text-white/55 space-y-1">
          <div className="font-semibold text-[#111113] dark:text-white/85 truncate">
            {status?.tokenConfigured
              ? status.botUsername
                ? `Telegram · @${status.botUsername}`
                : 'Telegram · подключён'
              : 'Telegram · симулятор'}
          </div>
          <div>
            Доступ: {store?.settings.paywallEnabled ? 'По подписке' : 'Открытый'}
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top bar */}
        <header className="sticky top-0 z-30 lg:static h-14 lg:h-16 bg-white/62 dark:bg-[#121422]/52 backdrop-blur-[34px] saturate-[200%] border-b border-black/[0.07] dark:border-white/[0.11] px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="hidden lg:inline text-[#6E6E73] dark:text-white/50 whitespace-nowrap">
              Панель бота
            </span>
            <span
              className="hidden lg:inline text-black/25 dark:text-white/25"
              aria-hidden="true"
            >
              /
            </span>
            <h1 className="ios-title text-[15px] sm:text-base font-bold truncate">
              {currentTabTitle}
            </h1>
            {status?.botUsername && (
              <span className="hidden sm:inline lg:hidden text-[11px] font-mono text-[#6E6E73] dark:text-white/50 truncate max-w-[140px] shrink-0">
                @{status.botUsername}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="panel-theme-toggle"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={isDark ? 'Светлая тема' : 'Тёмная тема'}
              className="ios-btn mp-btn-secondary inline-flex items-center justify-center w-11 h-11 min-h-[44px] sm:w-auto sm:px-3.5 gap-1.5 text-xs font-semibold rounded-[14px]"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-[#F5D98C]" />
              ) : (
                <Moon className="w-4 h-4 text-[#435BFF]" />
              )}
              <span className="hidden sm:inline">
                {isDark ? 'Светлая' : 'Тёмная'}
              </span>
            </button>

            <MagneticActionButton
              onClick={openMiniApp}
              className="mp-btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold rounded-[14px] whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#536DFF]" />
              Mini App
            </MagneticActionButton>

            <a
              href="/api/bot/export"
              download="packfind-bot.mjs"
              aria-label="Скачать код бота"
              className="ios-btn mp-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold rounded-[14px] whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Скачать код бота</span>
            </a>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-8 max-w-[1200px] w-full mx-auto">
          {loading && !store ? (
            <SpotlightSurface className="mp-panel-card p-6 sm:p-8 space-y-4">
              <div className="h-5 w-48 rounded-full bg-black/10 dark:bg-white/10 ios-shimmer" />
              <div className="h-24 w-full rounded-[16px] bg-black/[0.06] dark:bg-white/[0.06] ios-shimmer" />
              <div className="h-64 w-full rounded-[16px] bg-black/[0.06] dark:bg-white/[0.06] ios-shimmer" />
            </SpotlightSurface>
          ) : error && !store ? (
            <div
              role="alert"
              className="mp-panel-card p-5 flex items-center justify-between gap-4 border-rose-500/30"
            >
              <span className="text-sm text-rose-600 dark:text-rose-300">
                {error}
              </span>
              <button
                type="button"
                onClick={() => void loadData(true)}
                className="ios-btn mp-btn-primary px-4 min-h-[44px] text-xs font-semibold whitespace-nowrap"
              >
                Повторить
              </button>
            </div>
          ) : store && status ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={
                  prefersReduced || isLite
                    ? { opacity: 0 }
                    : { opacity: 0, y: 8 }
                }
                animate={
                  prefersReduced || isLite
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0 }
                }
                exit={prefersReduced || isLite ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: MP_EASE }}
              >
                {activeTab === 'overview' && (
                  <OverviewAndSimulator
                    store={store}
                    onStoreUpdate={setStore}
                    onNavigateTab={handleSelectTab}
                    onOpenMiniApp={openMiniApp}
                  />
                )}
                {activeTab === 'pack' && (
                  <PackManager store={store} onStoreUpdate={setStore} />
                )}
                {activeTab === 'tariffs' && (
                  <TariffsAndKeys store={store} onStoreUpdate={setStore} />
                )}
                {activeTab === 'users' && (
                  <UsersManager store={store} onStoreUpdate={setStore} />
                )}
                {activeTab === 'settings' && (
                  <TextsAndDeploy
                    store={store}
                    status={status}
                    onStoreUpdate={setStore}
                    onStatusUpdate={setStatus}
                    onOpenMiniApp={openMiniApp}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          ) : null}
        </main>
      </div>

      {/* Mobile Floating Dock Tab Bar (< lg) */}
      {!keyboardOpen && (
      <nav
        aria-label="Мобильное меню"
        className="lg:hidden fixed bottom-2.5 inset-x-0 z-40 px-3 pb-safe pointer-events-none"
      >
        <div
          className={`pointer-events-auto max-w-md mx-auto h-[54px] sm:h-[58px] p-1 grid grid-cols-5 gap-0.5 ${
            isDark ? 'ios-glass-bar-dark' : 'ios-glass-bar-light'
          }`}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-[999px] transition-colors ${
                  active
                    ? isDark
                      ? 'text-white'
                      : 'text-[#111113]'
                    : isDark
                      ? 'text-white/50 hover:text-white/85'
                      : 'text-black/50 hover:text-black/85'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="panel-mobile-dock"
                    transition={MP_SPRING}
                    className={`absolute inset-0 -z-10 rounded-[999px] ${
                      isDark
                        ? 'bg-white/[0.19] border border-white/[0.28] shadow-[0_4px_16px_rgba(83,109,255,0.20),inset_0_1px_0_rgba(255,255,255,0.34)]'
                        : 'bg-white/90 border border-black/[0.08] shadow-[0_4px_14px_rgba(18,28,64,0.10),inset_0_1px_0_rgba(255,255,255,1)]'
                    }`}
                  />
                )}
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    active ? 'text-[#536DFF]' : ''
                  }`}
                />
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      )}
    </div>
  );
}
