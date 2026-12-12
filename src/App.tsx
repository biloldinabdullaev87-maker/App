import { useEffect, useState } from 'react';
import {
  Database,
  Download,
  KeyRound,
  MessageSquareCode,
  Settings2,
  Smartphone,
  Users,
} from 'lucide-react';
import { fetchBotState, type TelegramStatus } from './api';
import type { BotStoreData } from './bot/types';
import { MiniAppView } from './components/MiniAppView';
import { OverviewAndSimulator } from './components/OverviewAndSimulator';
import { PackManager } from './components/PackManager';
import { TariffsAndKeys } from './components/TariffsAndKeys';
import { TextsAndDeploy } from './components/TextsAndDeploy';
import { UsersManager } from './components/UsersManager';

type TabId = 'overview' | 'pack' | 'tariffs' | 'users' | 'settings';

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
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [store, setStore] = useState<BotStoreData | null>(null);
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onPop = () => setIsMiniApp(checkIsMiniAppUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openMiniApp = () => {
    window.history.pushState(null, '', '/?miniapp=1');
    setIsMiniApp(true);
  };

  const exitMiniApp = () => {
    window.history.pushState(null, '', '/');
    setIsMiniApp(false);
    void loadData();
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBotState();
      setStore(res.store);
      setStatus(res.status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось загрузить данные бота',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center border-b border-slate-200">
          <span className="text-sm font-bold tracking-tight text-slate-900 leading-snug line-clamp-2">
            {store?.settings.botName || 'Gem Hunter · PayBot'}
          </span>
        </div>

        <nav
          aria-label="Основные разделы"
          className="flex-1 p-4 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">
            {status?.tokenConfigured
              ? status.botUsername
                ? `Telegram: @${status.botUsername}`
                : 'Telegram: подключён'
              : 'Telegram: режим симулятора'}
          </div>
          <div>
            Режим: {store?.settings.paywallEnabled ? 'Платный доступ' : 'Открытый'}
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar (compact sticky on mobile, full breadcrumb bar on desktop) */}
        <header className="sticky top-0 z-30 lg:static h-14 lg:h-16 bg-white/95 lg:bg-white backdrop-blur-md lg:backdrop-blur-none border-b border-slate-200 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="hidden lg:inline text-slate-500 whitespace-nowrap">
              Панель бота
            </span>
            <span className="hidden lg:inline text-slate-300" aria-hidden="true">
              /
            </span>
            <h1 className="text-[15px] sm:text-base font-bold lg:font-semibold text-slate-900 truncate">
              {currentTabTitle}
            </h1>
            {status?.botUsername && (
              <span className="hidden sm:inline lg:hidden text-[11px] font-mono text-slate-500 truncate max-w-[140px] shrink-0">
                @{status.botUsername}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={openMiniApp}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mini App
            </button>
            <a
              href="/api/bot/export"
              download="packfind-bot.mjs"
              aria-label="Скачать код бота"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 min-h-[38px] text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Скачать код бота</span>
            </a>
          </div>
        </header>

        {/* Main Content Viewport (extra bottom padding on mobile for bottom tab bar) */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-6 max-w-[1200px] w-full mx-auto">
          {loading && !store ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
              <div className="h-5 w-48 bg-slate-200 rounded" />
              <div className="h-24 w-full bg-slate-100 rounded-lg" />
              <div className="h-64 w-full bg-slate-100 rounded-lg" />
            </div>
          ) : error && !store ? (
            <div
              role="alert"
              className="bg-white border border-red-200 rounded-xl p-5 flex items-center justify-between gap-4"
            >
              <span className="text-sm text-red-700">{error}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg whitespace-nowrap"
              >
                Повторить
              </button>
            </div>
          ) : store && status ? (
            <>
              {activeTab === 'overview' && (
                <OverviewAndSimulator
                  store={store}
                  onStoreUpdate={setStore}
                  onNavigateTab={setActiveTab}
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
            </>
          ) : null}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (< lg, <= 60px + safe area) */}
      <nav
        aria-label="Мобильное меню"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
