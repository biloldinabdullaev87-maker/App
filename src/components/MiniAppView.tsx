import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useDrag } from '@use-gesture/react';
import {
  Bookmark,
  Gem,
  LayoutDashboard,
  RefreshCw,
  Search,
  Shield,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  useToast,
} from './ui/ToastProvider';
import {
  SmoothScrollProvider,
  useSmoothScroll,
} from './ui/SmoothScrollProvider';
import {
  ApiError,
  activateMiniAppKey,
  addMiniAppWatch,
  checkMiniAppCryptoInvoice,
  checkMiniAppWatch,
  extractApiErrorMessage,
  fetchMiniAppState,
  generateMiniAppAdminKey,
  grantMiniAppAdminSubscription,
  isAbortError,
  lockMiniAppUsername,
  removeMiniAppWatch,
  requestMiniAppCryptoInvoice,
  requestMiniAppInvoice,
  revokeMiniAppAdminSubscription,
  runMiniAppCheck,
  runMiniAppFind,
  saveMiniAppUsername,
  sendMiniAppAdminBroadcast,
  skipMiniAppUsername,
  updateMiniAppFilters,
  type MiniAppState,
} from '../api';
import {
  formatTabHash,
  parseTabFromHash,
  validateIntRange,
  validateKeyActivationInput,
  validatePatternMask,
  validatePrefixQuery,
  validateUsernameQuery,
} from '../utils/reliability';
import { useViewportKeyboard } from '../utils/useViewportKeyboard';
import type { BotLang, BroadcastAudience, TariffPlan } from '../bot/types';
import { AdminTab } from './miniapp/AdminTab';
import { AppleSpotlight, type SpotlightResult } from './miniapp/AppleSpotlight';
import { BidsTab } from './miniapp/BidsTab';
import { DashboardTab } from './miniapp/DashboardTab';
import {
  computePortfolioMetrics,
  getTimeOfDayGreeting,
  type RealAlertItem,
} from './miniapp/dashboardMetrics';
import { GemsTab } from './miniapp/GemsTab';
import {
  BottomSheet,
  IOS_EASE,
  IOS_SPRING,
  LiquidAmbientCanvas,
  LiquidGlassFilterDefs,
  LiquidSkeleton,
  useGlassPerformanceTier,
} from './miniapp/iosMotion';
import { getMiniAppCopy, resolveInitialMiniAppLang } from './miniapp/miniAppCopy';
import { MiniAppHeader } from './miniapp/MiniAppHeader';
import {
  LotDetailSheet,
  NotificationsSheet,
  StoriesSheet,
  SubscriptionCardsBlock,
} from './miniapp/MiniAppSheets';
import {
  createMiniAppThemeTokens,
  type MiniTab,
  type SheetLotPayload,
} from './miniapp/miniAppTheme';
import { SavedTab } from './miniapp/SavedTab';
import { SearchTab } from './miniapp/SearchTab';
import {
  getTelegramWebApp,
  initTelegramWebApp,
  syncTelegramChromeColors,
  triggerTelegramHaptic,
  useTelegramBackButton,
  useTelegramMainButton,
  useTelegramViewportAndTheme,
} from './miniapp/telegramSdk';

const ALL_MINI_TABS: readonly MiniTab[] = ['home', 'search', 'free', 'bids', 'saved', 'admin'];

const THEME_STORAGE_KEY = 'gem_hunter_miniapp_theme';
const LANG_STORAGE_KEY = 'gem_hunter_miniapp_lang';

export function MiniAppView({ onExitPreview }: { onExitPreview?: () => void }) {
  const tgWebApp = getTelegramWebApp();
  const initData = tgWebApp?.initData || '';
  const tgUser = tgWebApp?.initDataUnsafe?.user;
  const tgTheme = tgWebApp?.themeParams;
  const prefersReduced = useReducedMotion();
  const { showToast } = useToast();
  const { keyboardOpen, isOnline } = useViewportKeyboard();

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
    if (initData && tgWebApp?.colorScheme === 'light') {
      return 'light';
    }
    return 'dark';
  });
  const isDark = theme === 'dark';

  const [lang, setLang] = useState<BotLang>(() =>
    resolveInitialMiniAppLang(tgUser?.language_code),
  );
  const copy = useMemo(() => getMiniAppCopy(lang), [lang]);
  const tgAccent = tgTheme?.accent_text_color || tgTheme?.button_color || '#536DFF';
  const tokens = useMemo(
    () => createMiniAppThemeTokens(isDark, tgAccent),
    [isDark, tgAccent],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    syncTelegramChromeColors(isDark);
  }, [theme, isDark]);

  useEffect(() => {
    initTelegramWebApp();
  }, []);

  const handleTelegramThemeSync = useCallback((scheme: 'light' | 'dark') => {
    setTheme(scheme);
  }, []);

  useTelegramViewportAndTheme(handleTelegramThemeSync);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        triggerTelegramHaptic('light');
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [previewUserId, setPreviewUserId] = useState<string>('100200301');
  const [state, setState] = useState<MiniAppState | null>(null);
  const [activeTab, setActiveTabState] = useState<MiniTab>(() => {
    if (typeof window === 'undefined') return 'home';
    return parseTabFromHash(window.location.hash, ALL_MINI_TABS) || 'home';
  });

  const setActiveTab = useCallback((nextTab: MiniTab, syncHistory = true) => {
    setActiveTabState((prev) => {
      if (prev === nextTab) return prev;
      if (syncHistory && typeof window !== 'undefined') {
        try {
          window.history.pushState(
            { miniTab: nextTab },
            '',
            formatTabHash(nextTab),
          );
        } catch {
          // ignore restricted history environments
        }
      }
      return nextTab;
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = (ev: PopStateEvent) => {
      const fromState = (ev.state as { miniTab?: MiniTab } | null)?.miniTab;
      const fromHash = parseTabFromHash(window.location.hash, ALL_MINI_TABS);
      const target = fromState || fromHash || 'home';
      setActiveTabState(target);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [detailLot, setDetailLot] = useState<SheetLotPayload | null>(null);
  const [storiesCard, setStoriesCard] = useState<{
    username: string;
    ton: number;
    note: string;
  } | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  const [checkWord, setCheckWord] = useState('');
  const [keyCode, setKeyCode] = useState('');
  const [prefixInput, setPrefixInput] = useState('');
  const [maskInput, setMaskInput] = useState('');
  const [copiedGem, setCopiedGem] = useState<string | null>(null);
  const [watchInput, setWatchInput] = useState('');
  const [pendingCrypto, setPendingCrypto] = useState<{
    invoiceId: string;
    payUrl: string;
    amountUsdt: number;
    previewMode: boolean;
    planName: string;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const [adminTarget, setAdminTarget] = useState('');
  const [adminDays, setAdminDays] = useState('7');
  const [adminPlanName, setAdminPlanName] = useState('');
  const [adminKeyDays, setAdminKeyDays] = useState('7');
  const [adminKeyUses, setAdminKeyUses] = useState('1');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copiedGenerated, setCopiedGenerated] = useState(false);
  const [adminBroadcastText, setAdminBroadcastText] = useState('');
  const [adminBroadcastAud, setAdminBroadcastAud] =
    useState<BroadcastAudience>('all');

  // Inline form validation errors (preserved on failure)
  const [checkError, setCheckError] = useState<string | null>(null);
  const [maskError, setMaskError] = useState<string | null>(null);
  const [prefixError, setPrefixError] = useState<string | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [grantFormError, setGrantFormError] = useState<string | null>(null);
  const [keyFormError, setKeyFormError] = useState<string | null>(null);
  const [broadcastFormError, setBroadcastFormError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorIsAuth, setLoadErrorIsAuth] = useState(false);
  const [pendingActions, setPendingActions] = useState<Set<string>>(() => new Set());
  const inFlightLockRef = useRef<Set<string>>(new Set());
  const loadAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const wasOfflineRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  const [checkedCard, setCheckedCard] = useState<{
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    note: string;
  } | null>(null);

  const acquireLock = useCallback((actionKey: string): boolean => {
    if (inFlightLockRef.current.has(actionKey)) return false;
    inFlightLockRef.current.add(actionKey);
    setPendingActions(new Set(inFlightLockRef.current));
    return true;
  }, []);

  const releaseLock = useCallback((actionKey: string): void => {
    inFlightLockRef.current.delete(actionKey);
    setPendingActions(new Set(inFlightLockRef.current));
  }, []);

  const hasOpenOverlay =
    paySheetOpen ||
    notificationsOpen ||
    detailLot !== null ||
    storiesCard !== null ||
    spotlightOpen;

  const handleTelegramBack = useCallback(() => {
    if (spotlightOpen) {
      setSpotlightOpen(false);
      return;
    }
    if (storiesCard) {
      setStoriesCard(null);
      return;
    }
    if (detailLot) {
      setDetailLot(null);
      return;
    }
    if (notificationsOpen) {
      setNotificationsOpen(false);
      return;
    }
    if (paySheetOpen) {
      setPaySheetOpen(false);
      return;
    }
    if (activeTab !== 'home') {
      setActiveTab('home');
    }
  }, [
    spotlightOpen,
    storiesCard,
    detailLot,
    notificationsOpen,
    paySheetOpen,
    activeTab,
    setActiveTab,
  ]);

  useTelegramBackButton(hasOpenOverlay || activeTab !== 'home', handleTelegramBack);

  const loadState = useCallback(
    async (opts?: { overrideUserId?: string; force?: boolean }) => {
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      const reqId = ++loadSeqRef.current;

      setLoadError(null);
      setLoadErrorIsAuth(false);
      try {
        const next = await fetchMiniAppState(
          initData,
          initData ? undefined : opts?.overrideUserId ?? previewUserId,
          { force: opts?.force, signal: controller.signal },
        );
        if (controller.signal.aborted || reqId !== loadSeqRef.current) return;
        setState(next);
        setPrefixInput(next.personalFilter?.prefix || '');
        setMaskInput(next.personalFilter?.mask || '');
        const hasSavedLang =
          typeof window !== 'undefined' &&
          Boolean(window.localStorage.getItem(LANG_STORAGE_KEY));
        if (!hasSavedLang && next.user.lang) {
          setLang(next.user.lang);
        }
      } catch (err) {
        if (isAbortError(err) || reqId !== loadSeqRef.current) return;
        const isAuthErr = err instanceof ApiError && err.status === 401;
        setLoadErrorIsAuth(isAuthErr);
        const msg = isAuthErr
          ? lang === 'en'
            ? 'Telegram WebApp session expired or signature mismatch. Close this window and reopen via /app in the bot.'
            : 'Сессия Telegram WebApp устарела или подпись не подтвердилась. Закройте окно и откройте Mini App заново командой /app.'
          : extractApiErrorMessage(err, 'Failed to load Mini App');
        setLoadError(msg);
        showToast(msg, { kind: 'error' });
      }
    },
    [initData, previewUserId, showToast, lang],
  );

  useEffect(() => {
    void loadState();
    return () => {
      loadAbortRef.current?.abort();
    };
  }, [loadState]);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      showToast(
        lang === 'en'
          ? 'Connection lost — actions will resume when online'
          : 'Нет соединения с интернетом',
        { kind: 'error', id: 'offline-status' },
      );
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      showToast(
        lang === 'en' ? 'Connection restored — syncing…' : 'Соединение восстановлено',
        { kind: 'success', id: 'offline-status' },
      );
      void loadState({ force: true });
    }
  }, [isOnline, lang, loadState, showToast]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleSpotlightLookup = useCallback(
    async (query: string, signal?: AbortSignal): Promise<SpotlightResult | null> => {
      const res = await runMiniAppCheck(
        query,
        initData,
        initData ? undefined : previewUserId,
        { signal },
      );
      if (!signal?.aborted) {
        setState(res.state);
      }
      return res.result;
    },
    [initData, previewUserId],
  );

  const applyFilterPatch = async (
    patch: Parameters<typeof updateMiniAppFilters>[0],
  ) => {
    const uiLang = lang === 'en' ? 'en' : 'ru';
    if (patch.mask !== undefined) {
      if (patch.mask.trim() === '') {
        setMaskError(null);
      } else {
        const resMask = validatePatternMask(patch.mask, uiLang);
        if (!resMask.ok) {
          setMaskError(resMask.error || null);
          showToast(resMask.error || 'Некорректная маска', { kind: 'error' });
          return;
        }
        setMaskError(null);
        patch = { ...patch, mask: resMask.value };
      }
    }
    if (patch.prefix !== undefined) {
      if (patch.prefix.trim() === '') {
        setPrefixError(null);
      } else {
        const resPrefix = validatePrefixQuery(patch.prefix, uiLang);
        if (!resPrefix.ok) {
          setPrefixError(resPrefix.error || null);
          showToast(resPrefix.error || 'Некорректный префикс', { kind: 'error' });
          return;
        }
        setPrefixError(null);
        patch = { ...patch, prefix: resPrefix.value };
      }
    }

    if (!acquireLock('filter')) return;
    triggerTelegramHaptic('light');

    const snapshot = state;
    const prevMask = maskInput;
    const prevPrefix = prefixInput;

    // Optimistic filter update for instantaneous response
    if (snapshot) {
      setState((cur) => {
        if (!cur) return cur;
        const nextPf = patch.reset
          ? {
              ...cur.personalFilter,
              minTon: null,
              wordsOnly: null,
              pattern: 'any' as const,
              lengthMode: 'any' as const,
              prefix: '',
              mask: '',
            }
          : {
              ...cur.personalFilter,
              ...(patch.minTon !== undefined ? { minTon: patch.minTon } : {}),
              ...(patch.wordsOnly !== undefined ? { wordsOnly: patch.wordsOnly } : {}),
              ...(patch.pattern !== undefined ? { pattern: patch.pattern } : {}),
              ...(patch.lengthMode !== undefined ? { lengthMode: patch.lengthMode } : {}),
              ...(patch.prefix !== undefined ? { prefix: patch.prefix } : {}),
              ...(patch.mask !== undefined ? { mask: patch.mask } : {}),
              ...(patch.notifyOnFind !== undefined ? { notifyOnFind: patch.notifyOnFind } : {}),
            };
        return {
          ...cur,
          personalFilter: nextPf,
          effectiveFilter: {
            ...cur.effectiveFilter,
            minTon: nextPf.minTon ?? cur.settings.minTon,
            wordsOnly: nextPf.wordsOnly ?? cur.settings.wordsOnly,
            pattern: nextPf.pattern,
            lengthMode: nextPf.lengthMode,
            prefix: nextPf.prefix,
            mask: nextPf.mask || '',
            notifyOnFind: nextPf.notifyOnFind,
          },
        };
      });
    }

    try {
      const res = await updateMiniAppFilters(
        patch,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setPrefixInput(res.state.personalFilter?.prefix || '');
      setMaskInput(res.state.personalFilter?.mask || '');
      if (patch.reset) {
        showToast(lang === 'en' ? 'Filters reset' : 'Фильтры сброшены', { kind: 'info' });
      }
    } catch (err) {
      if (snapshot) setState(snapshot);
      setMaskInput(prevMask);
      setPrefixInput(prevPrefix);
      showToast(
        extractApiErrorMessage(err, lang === 'en' ? 'Failed to update filters' : 'Не удалось обновить фильтры'),
        { kind: 'error' },
      );
    } finally {
      releaseLock('filter');
    }
  };

  const toggleLanguage = () => {
    const nextLang: BotLang = lang === 'ru' ? 'en' : 'ru';
    triggerTelegramHaptic('light');
    setLang(nextLang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore
    }
    void applyFilterPatch({ lang: nextLang });
  };

  const toggleTheme = () => {
    triggerTelegramHaptic('light');
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleFindPack = useCallback(async () => {
    if (!acquireLock('find')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await runMiniAppFind(
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (res.found.length > 0) {
        triggerTelegramHaptic('success');
        showToast(
          lang === 'en'
            ? `Found available gems: ${res.found.length}`
            : `Найдено свободных юзов: ${res.found.length}`,
          { kind: 'success' },
        );
        setActiveTab('free');
      } else if (res.warning) {
        showToast(res.warning, { kind: 'info' });
      } else {
        showToast(
          lang === 'en'
            ? `Scanned ${res.checked} — none available in batch`
            : `Проверено ${res.checked} — свободных не найдено`,
          { kind: 'info' },
        );
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Search error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('find');
    }
  }, [acquireLock, initData, lang, previewUserId, releaseLock, setActiveTab, showToast]);

  const handleFindPackRef = useRef(handleFindPack);
  handleFindPackRef.current = handleFindPack;

  const handleCheckOne = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateUsernameQuery(checkWord, lang === 'en' ? 'en' : 'ru');
    if (!validation.ok || !validation.value) {
      setCheckError(validation.error || null);
      return;
    }
    setCheckError(null);
    if (!acquireLock('check')) return;
    triggerTelegramHaptic('light');
    setBusy(true);
    try {
      const res = await runMiniAppCheck(
        validation.value,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setCheckedCard(res.result);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Check error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('check');
    }
  };

  const handleSave = async (username: string) => {
    const key = `save:${username}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('success');

    const snapshot = state;
    const prevChecked = checkedCard;
    if (snapshot && !snapshot.saved.some((s) => s.username === username)) {
      const matchingGem = snapshot.freeGems.find((g) => g.username === username);
      setState({
        ...snapshot,
        saved: [
          {
            username,
            link: `https://t.me/${username}`,
            estimateTon: matchingGem?.estimateTon ?? prevChecked?.ton ?? null,
            createdAt: new Date().toISOString(),
          },
          ...snapshot.saved,
        ],
      });
    }
    if (checkedCard?.username === username) setCheckedCard(null);

    try {
      const res = await saveMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(
        res.alreadySaved
          ? `@${username} ${lang === 'en' ? 'is already saved' : 'уже в сохранённых'}`
          : `@${username} ${lang === 'en' ? 'saved!' : 'сохранён в подборку'}`,
        { kind: 'success' },
      );
    } catch (err) {
      if (snapshot) setState(snapshot);
      if (prevChecked?.username === username) setCheckedCard(prevChecked);
      showToast(extractApiErrorMessage(err, 'Save error'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleSkip = async (username: string) => {
    const key = `skip:${username}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('light');

    const snapshot = state;
    if (snapshot) {
      setState({
        ...snapshot,
        freeGems: snapshot.freeGems.filter((g) => g.username !== username),
      });
    }

    try {
      const res = await skipMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      if (snapshot) setState(snapshot);
      showToast(extractApiErrorMessage(err, 'Skip error'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleLock = async (username: string) => {
    const key = `lock:${username}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('medium');

    const snapshot = state;
    const prevChecked = checkedCard;
    if (snapshot) {
      setState({
        ...snapshot,
        freeGems: snapshot.freeGems.filter((g) => g.username !== username),
      });
    }
    if (checkedCard?.username === username) setCheckedCard(null);

    try {
      const res = await lockMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(
        lang === 'en'
          ? `@${username} marked as TG restricted & hidden`
          : `@${username} отмечен как ограниченный Telegram и скрыт`,
        { kind: 'info' },
      );
    } catch (err) {
      if (snapshot) setState(snapshot);
      if (prevChecked?.username === username) setCheckedCard(prevChecked);
      showToast(extractApiErrorMessage(err, 'Error'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handlePayStars = async (tariff?: TariffPlan) => {
    if (!acquireLock('pay:stars')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await requestMiniAppInvoice(
        !initData,
        initData,
        initData ? undefined : previewUserId,
        tariff?.id,
      );
      if (res.invoiceLink && tgWebApp?.openInvoice) {
        tgWebApp.openInvoice(res.invoiceLink, (status) => {
          if (status === 'paid') {
            triggerTelegramHaptic('success');
            setPaySheetOpen(false);
            showToast(
              lang === 'en'
                ? 'Telegram Stars paid! Subscription active.'
                : 'Оплата Stars прошла! Подписка активирована.',
              { kind: 'success' },
            );
            void loadState({ force: true });
          }
        });
      } else if (res.previewPaid && res.state) {
        triggerTelegramHaptic('success');
        setState(res.state);
        setPaySheetOpen(false);
        const days = res.tariff?.durationDays || tariff?.durationDays || 30;
        const stars = res.tariff?.starsPrice || tariff?.starsPrice || 150;
        showToast(
          lang === 'en'
            ? `Test payment ${stars} ⭐ complete! Active for ${days}d.`
            : `Тестовая оплата ${stars} ⭐ выполнена! Подписка активна на ${days} дн.`,
          { kind: 'success' },
        );
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Invoice error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('pay:stars');
    }
  };

  const handlePayCrypto = async (plan: TariffPlan) => {
    if (!acquireLock('pay:crypto')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await requestMiniAppCryptoInvoice(
        plan.id,
        false,
        initData,
        initData ? undefined : previewUserId,
      );
      setPendingCrypto({
        invoiceId: res.invoice.invoiceId,
        payUrl: res.invoice.payUrl,
        amountUsdt: res.invoice.amountUsdt,
        previewMode: res.previewMode,
        planName: plan.name,
      });
      showToast(`${copy.cryptoCreatedToast} ${res.invoice.amountUsdt} USDT`, {
        kind: 'info',
      });
    } catch (err) {
      showToast(extractApiErrorMessage(err, '@CryptoBot error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('pay:crypto');
    }
  };

  const handleConfirmCrypto = async (forceSimulatedPaid = false) => {
    if (!pendingCrypto || !acquireLock('crypto:check')) return;
    triggerTelegramHaptic('light');
    setBusy(true);
    try {
      const res = await checkMiniAppCryptoInvoice(
        pendingCrypto.invoiceId,
        forceSimulatedPaid,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (res.ok) {
        triggerTelegramHaptic('success');
        setPendingCrypto(null);
        setPaySheetOpen(false);
        showToast(copy.cryptoPaidToast, { kind: 'success' });
      } else {
        showToast(copy.cryptoPendingToast, { kind: 'info' });
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Check invoice error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('crypto:check');
    }
  };

  const handleAddWatch = async (username: string) => {
    const validation = validateUsernameQuery(username, lang === 'en' ? 'en' : 'ru');
    if (!validation.ok || !validation.value) {
      setWatchError(validation.error || null);
      return;
    }
    setWatchError(null);
    const clean = validation.value;
    const key = `watch:add:${clean}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('light');
    setBusy(true);
    try {
      const res = await addMiniAppWatch(
        clean,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setWatchInput('');
      showToast(
        res.alreadyExists
          ? `@${clean} ${lang === 'en' ? 'already in Sniper' : 'уже в снайпере'}`
          : `@${clean} ${lang === 'en' ? 'added to Sniper' : 'добавлен в снайпер'}`,
        { kind: 'success' },
      );
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Watch error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock(key);
    }
  };

  const handleRemoveWatch = async (username: string) => {
    const key = `watch:del:${username}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('light');

    const snapshot = state;
    if (snapshot) {
      setState({
        ...snapshot,
        watchlist: (snapshot.watchlist || []).filter((w) => w.username !== username),
      });
    }

    try {
      const res = await removeMiniAppWatch(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      if (snapshot) setState(snapshot);
      showToast(extractApiErrorMessage(err, 'Remove watch error'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleCheckWatchAll = async () => {
    if (!acquireLock('watch:check')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await checkMiniAppWatch(
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(
        lang === 'en'
          ? `Sniper scanned ${res.checkedCount} handles, hot alerts: ${res.alertsCount}`
          : `Снайпер проверил ${res.checkedCount} юз., горячих: ${res.alertsCount}`,
        { kind: 'success' },
      );
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Watch scan error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('watch:check');
    }
  };

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateKeyActivationInput(keyCode, lang === 'en' ? 'en' : 'ru');
    if (!validation.ok || !validation.value) {
      setKeyError(validation.error || null);
      return;
    }
    setKeyError(null);
    if (!acquireLock('activate-key')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await activateMiniAppKey(
        validation.value,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (res.ok) {
        triggerTelegramHaptic('success');
        setKeyCode('');
        setPaySheetOpen(false);
        showToast(res.message, { kind: 'success' });
      } else {
        setKeyError(res.message);
        showToast(res.message, { kind: 'error' });
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Key error');
      setKeyError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('activate-key');
    }
  };

  const handleAdminGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const uiLang = lang === 'en' ? 'en' : 'ru';
    if (!adminTarget.trim()) {
      setGrantFormError(
        uiLang === 'en' ? 'Enter @username or Telegram ID' : 'Укажите @username или Telegram ID',
      );
      return;
    }
    const daysValidation = validateIntRange(
      adminDays,
      1,
      36500,
      uiLang === 'en' ? 'Days' : 'Срок',
      uiLang,
    );
    if (!daysValidation.ok || !daysValidation.value) {
      setGrantFormError(daysValidation.error || null);
      return;
    }
    setGrantFormError(null);
    if (!acquireLock('admin:grant')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await grantMiniAppAdminSubscription(
        {
          target: adminTarget.trim(),
          days: daysValidation.value,
          planName: adminPlanName.trim() || undefined,
        },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(res.message, { kind: 'success' });
      setAdminTarget('');
      setAdminPlanName('');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Grant error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('admin:grant');
    }
  };

  const handleAdminGenKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const uiLang = lang === 'en' ? 'en' : 'ru';
    const daysValidation = validateIntRange(
      adminKeyDays,
      1,
      36500,
      uiLang === 'en' ? 'Days' : 'Дни',
      uiLang,
    );
    if (!daysValidation.ok || !daysValidation.value) {
      setKeyFormError(daysValidation.error || null);
      return;
    }
    const usesValidation = validateIntRange(
      adminKeyUses,
      1,
      10000,
      uiLang === 'en' ? 'Uses' : 'Активации',
      uiLang,
    );
    if (!usesValidation.ok || !usesValidation.value) {
      setKeyFormError(usesValidation.error || null);
      return;
    }
    setKeyFormError(null);
    if (!acquireLock('admin:genkey')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const durationDays = daysValidation.value;
      const maxUses = usesValidation.value;
      const res = await generateMiniAppAdminKey(
        { durationDays, maxUses },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setGeneratedKey(res.key.code);
      showToast(
        lang === 'en'
          ? `Key for ${durationDays >= 3650 ? 'lifetime' : `${durationDays}d`} created`
          : `Ключ на ${durationDays >= 3650 ? 'навсегда' : `${durationDays} дн.`} создан`,
        { kind: 'success' },
      );
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Key generation error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('admin:genkey');
    }
  };

  const handleAdminBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminBroadcastText.trim()) {
      setBroadcastFormError(
        lang === 'en' ? 'Enter a broadcast message' : 'Введите текст рассылки',
      );
      return;
    }
    setBroadcastFormError(null);
    if (!acquireLock('admin:broadcast')) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await sendMiniAppAdminBroadcast(
        { message: adminBroadcastText.trim(), audience: adminBroadcastAud },
        initData,
        initData ? undefined : previewUserId,
      );
      showToast(res.message, { kind: 'success' });
      setAdminBroadcastText('');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Broadcast error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock('admin:broadcast');
    }
  };

  const handleAdminQuickGrant = async (
    targetId: string,
    days: number,
    planName?: string,
  ) => {
    const key = `admin:quick:${targetId}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('light');
    setBusy(true);
    try {
      const res = await grantMiniAppAdminSubscription(
        { target: targetId, days, planName },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(res.message, { kind: 'success' });
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Grant error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock(key);
    }
  };

  const handleAdminRevoke = async (targetId: string) => {
    const key = `admin:revoke:${targetId}`;
    if (!acquireLock(key)) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    try {
      const res = await revokeMiniAppAdminSubscription(
        targetId,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      showToast(
        lang === 'en' ? 'Subscription revoked' : 'Подписка пользователя отозвана',
        { kind: 'info' },
      );
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Revoke error'), { kind: 'error' });
    } finally {
      setBusy(false);
      releaseLock(key);
    }
  };

  const copyUsername = (username: string) => {
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(`@${username}`);
    setCopiedGem(username);
    showToast(`@${username} ${lang === 'en' ? 'copied' : 'скопирован'}`, {
      kind: 'success',
      durationMs: 1800,
    });
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(
      () => setCopiedGem((prev) => (prev === username ? null : prev)),
      1400,
    );
  };

  const copyReferral = () => {
    if (!state?.referral?.link) return;
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(state.referral.link);
    setCopiedRef(true);
    showToast(lang === 'en' ? 'Referral link copied' : 'Реферальная ссылка скопирована', {
      kind: 'success',
      durationMs: 1800,
    });
    window.setTimeout(() => setCopiedRef(false), 1500);
  };

  const metrics = useMemo(
    () => (state ? computePortfolioMetrics(state) : null),
    [state],
  );

  const isAdmin = state?.user.role === 'admin';
  const currentTab: MiniTab =
    activeTab === 'admin' && !isAdmin ? 'home' : activeTab;

  const hasAccess = Boolean(
    state && (!state.settings.paywallEnabled || state.user.activeSubscription),
  );
  const trialSearchesLeft = state?.user.freeSearchesLeft || 0;
  const canSearch = Boolean(state && (hasAccess || trialSearchesLeft > 0));

  const handleMainButtonClick = useCallback(() => {
    if (!canSearch) {
      setPaySheetOpen(true);
      return;
    }
    void handleFindPackRef.current();
  }, [canSearch]);

  useTelegramMainButton({
    visible:
      Boolean(state) &&
      Boolean(initData) &&
      !hasOpenOverlay &&
      (currentTab === 'home' || currentTab === 'search'),
    text: canSearch
      ? !hasAccess && trialSearchesLeft > 0
        ? `${copy.quickSearchTrial} (${trialSearchesLeft})`
        : copy.quickSearchBtn
      : copy.openPaySheetBtn,
    busy,
    onClick: handleMainButtonClick,
  });

  if (!state) {
    return (
      <div
        data-theme={theme}
        className={`ios-miniapp-root min-h-screen ${tokens.rootBg} px-3.5 sm:px-5 pt-6 pb-20`}
      >
        <div className="max-w-md md:max-w-3xl lg:max-w-5xl mx-auto space-y-4">
          {loadError ? (
            <div
              role="alert"
              className={`p-6 text-center space-y-4 ${tokens.cardCls}`}
            >
              <p className={`text-sm font-semibold ${isDark ? 'text-rose-200' : 'text-rose-700'}`}>
                {loadError}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void loadState({ force: true })}
                  className={`ios-btn inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs font-semibold ${tokens.primaryBtnCls}`}
                >
                  <RefreshCw className="w-4 h-4" />
                  {lang === 'en' ? 'Retry' : 'Повторить'}
                </button>
                {loadErrorIsAuth && tgWebApp?.close && (
                  <button
                    type="button"
                    onClick={() => tgWebApp.close?.()}
                    className={`ios-btn inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs font-semibold ${tokens.subBtnCls}`}
                  >
                    <X className="w-4 h-4" />
                    {lang === 'en' ? 'Close Mini App' : 'Закрыть окно'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className={`p-4 sm:p-5 ${tokens.cardCls} flex items-center justify-between gap-3`}>
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full ios-shimmer ${
                      isDark ? 'bg-white/10' : 'bg-black/8'
                    }`}
                  />
                  <div className="space-y-2">
                    <div
                      className={`h-3.5 w-28 rounded-full ios-shimmer ${
                        isDark ? 'bg-white/10' : 'bg-black/8'
                      }`}
                    />
                    <div
                      className={`h-3 w-40 rounded-full ios-shimmer ${
                        isDark ? 'bg-white/10' : 'bg-black/8'
                      }`}
                    />
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <div className={`w-11 h-11 rounded-full ios-shimmer ${isDark ? 'bg-white/10' : 'bg-black/8'}`} />
                  <div className={`w-11 h-11 rounded-full ios-shimmer ${isDark ? 'bg-white/10' : 'bg-black/8'}`} />
                </div>
              </div>
              <LiquidSkeleton isDark={isDark} variant="hero" />
              <p className={`text-center text-xs font-medium ${tokens.mutedCls}`}>
                {copy.loading}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const tariffsList =
    state.tariffs && state.tariffs.length > 0
      ? state.tariffs
      : state.tariff
        ? [state.tariff]
        : [];

  const bidAlerts = state.fragmentAlerts || [];

  const displayFirstName =
    tgUser?.first_name || state.user.firstName || state.user.username;
  const displayFullName =
    [tgUser?.first_name, tgUser?.last_name]
      .filter(Boolean)
      .join(' ')
      .trim() || displayFirstName;

  const greeting = getTimeOfDayGreeting(new Date().getHours(), lang);

  const tabItems: {
    id: MiniTab;
    label: string;
    badge?: number;
    icon: typeof Search;
  }[] = [
    { id: 'home', label: copy.tabs.home, icon: LayoutDashboard },
    { id: 'search', label: copy.tabs.search, icon: Search },
    {
      id: 'free',
      label: copy.tabs.free,
      badge: state.freeGems.length || undefined,
      icon: Gem,
    },
    {
      id: 'bids',
      label: copy.tabs.bids,
      badge: bidAlerts.length || undefined,
      icon: TrendingDown,
    },
    {
      id: 'saved',
      label: copy.tabs.saved,
      badge: state.saved.length || undefined,
      icon: Bookmark,
    },
    ...(isAdmin ? [{ id: 'admin' as const, label: copy.tabs.admin, icon: Shield }] : []),
  ];

  const subscriptionCardsNode = (
    <SubscriptionCardsBlock
      tariffsList={tariffsList}
      copy={copy}
      tokens={tokens}
      busy={busy}
      pendingCrypto={pendingCrypto}
      keyCode={keyCode}
      keyError={keyError}
      onChangeKeyCode={(v) => {
        setKeyCode(v);
        if (keyError) setKeyError(null);
      }}
      onPayStars={(plan) => void handlePayStars(plan)}
      onPayCrypto={(plan) => void handlePayCrypto(plan)}
      onConfirmCrypto={(sim) => void handleConfirmCrypto(sim)}
      onActivateKey={handleActivateKey}
    />
  );

  return (
    <SmoothScrollProvider locked={hasOpenOverlay}>
      <MiniAppShellContent
        theme={theme}
        isDark={isDark}
        tokens={tokens}
        state={state}
        displayFullName={displayFullName}
        greeting={greeting}
        avatarUrl={tgUser?.photo_url}
        lang={lang}
        copy={copy}
        alertCount={metrics?.activeAlerts.length || 0}
        previewUserId={previewUserId}
        setPreviewUserId={setPreviewUserId}
        onExitPreview={onExitPreview}
        setNotificationsOpen={setNotificationsOpen}
        setSpotlightOpen={setSpotlightOpen}
        toggleLanguage={toggleLanguage}
        toggleTheme={toggleTheme}
        hasAccess={hasAccess}
        currentTab={currentTab}
        setActiveTab={setActiveTab}
        trialSearchesLeft={trialSearchesLeft}
        subscriptionCardsNode={subscriptionCardsNode}
        prefersReduced={prefersReduced}
        canSearch={canSearch}
        busy={busy}
        keyboardOpen={keyboardOpen}
        pendingActions={pendingActions}
        copiedGem={copiedGem}
        copiedRef={copiedRef}
        handleFindPack={() => void handleFindPack()}
        setPaySheetOpen={setPaySheetOpen}
        handleSave={(u) => void handleSave(u)}
        copyUsername={copyUsername}
        setDetailLot={setDetailLot}
        copyReferral={copyReferral}
        checkWord={checkWord}
        setCheckWord={(v) => {
          setCheckWord(v);
          if (checkError) setCheckError(null);
        }}
        checkedCard={checkedCard}
        maskInput={maskInput}
        setMaskInput={(v) => {
          setMaskInput(v);
          if (maskError) setMaskError(null);
        }}
        prefixInput={prefixInput}
        setPrefixInput={(v) => {
          setPrefixInput(v);
          if (prefixError) setPrefixError(null);
        }}
        watchInput={watchInput}
        setWatchInput={(v) => {
          setWatchInput(v);
          if (watchError) setWatchError(null);
        }}
        checkError={checkError}
        maskError={maskError}
        prefixError={prefixError}
        watchError={watchError}
        applyFilterPatch={(patch) => void applyFilterPatch(patch)}
        handleCheckOne={handleCheckOne}
        handleLock={(u) => void handleLock(u)}
        handleAddWatch={(u) => void handleAddWatch(u)}
        handleRemoveWatch={(u) => void handleRemoveWatch(u)}
        handleCheckWatchAll={() => void handleCheckWatchAll()}
        handleSkip={(u) => void handleSkip(u)}
        setStoriesCard={setStoriesCard}
        isAdmin={isAdmin}
        adminTarget={adminTarget}
        setAdminTarget={(v) => {
          setAdminTarget(v);
          if (grantFormError) setGrantFormError(null);
        }}
        adminDays={adminDays}
        setAdminDays={(v) => {
          setAdminDays(v);
          if (grantFormError) setGrantFormError(null);
        }}
        adminPlanName={adminPlanName}
        setAdminPlanName={setAdminPlanName}
        adminKeyDays={adminKeyDays}
        setAdminKeyDays={(v) => {
          setAdminKeyDays(v);
          if (keyFormError) setKeyFormError(null);
        }}
        adminKeyUses={adminKeyUses}
        setAdminKeyUses={(v) => {
          setAdminKeyUses(v);
          if (keyFormError) setKeyFormError(null);
        }}
        generatedKey={generatedKey}
        copiedGenerated={copiedGenerated}
        adminBroadcastText={adminBroadcastText}
        setAdminBroadcastText={(v) => {
          setAdminBroadcastText(v);
          if (broadcastFormError) setBroadcastFormError(null);
        }}
        adminBroadcastAud={adminBroadcastAud}
        setAdminBroadcastAud={setAdminBroadcastAud}
        grantFormError={grantFormError}
        keyFormError={keyFormError}
        broadcastFormError={broadcastFormError}
        handleAdminGrant={handleAdminGrant}
        handleAdminBroadcast={handleAdminBroadcast}
        handleAdminGenKey={handleAdminGenKey}
        setCopiedGenerated={setCopiedGenerated}
        handleAdminQuickGrant={(id, days, name) =>
          void handleAdminQuickGrant(id, days, name)
        }
        handleAdminRevoke={(id) => void handleAdminRevoke(id)}
        tabItems={tabItems}
        tgAccent={tgAccent}
        paySheetOpen={paySheetOpen}
        notificationsOpen={notificationsOpen}
        alerts={metrics?.activeAlerts || []}
        detailLot={detailLot}
        storiesCard={storiesCard}
        onStoriesCopied={(msg) => showToast(msg, { kind: 'success' })}
        spotlightOpen={spotlightOpen}
        handleSpotlightLookup={handleSpotlightLookup}
      />
    </SmoothScrollProvider>
  );
}

interface MiniAppTabItem {
  id: MiniTab;
  label: string;
  badge?: number;
  icon: typeof Search;
}

interface MiniAppShellContentProps {
  theme: 'light' | 'dark';
  isDark: boolean;
  tokens: ReturnType<typeof createMiniAppThemeTokens>;
  state: MiniAppState;
  displayFullName: string;
  greeting: string;
  avatarUrl?: string;
  lang: BotLang;
  copy: ReturnType<typeof getMiniAppCopy>;
  alertCount: number;
  previewUserId: string;
  setPreviewUserId: (id: string) => void;
  onExitPreview?: () => void;
  setNotificationsOpen: (open: boolean) => void;
  setSpotlightOpen: (open: boolean) => void;
  toggleLanguage: () => void;
  toggleTheme: () => void;
  hasAccess: boolean;
  currentTab: MiniTab;
  setActiveTab: (tab: MiniTab) => void;
  trialSearchesLeft: number;
  subscriptionCardsNode: ReactNode;
  prefersReduced: boolean | null;
  canSearch: boolean;
  busy: boolean;
  keyboardOpen: boolean;
  pendingActions: Set<string>;
  copiedGem: string | null;
  copiedRef: boolean;
  handleFindPack: () => void;
  setPaySheetOpen: (open: boolean) => void;
  handleSave: (username: string) => void;
  copyUsername: (username: string) => void;
  setDetailLot: (lot: SheetLotPayload | null) => void;
  copyReferral: () => void;
  checkWord: string;
  setCheckWord: (val: string) => void;
  checkedCard: {
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    note: string;
  } | null;
  maskInput: string;
  setMaskInput: (val: string) => void;
  prefixInput: string;
  setPrefixInput: (val: string) => void;
  watchInput: string;
  setWatchInput: (val: string) => void;
  checkError: string | null;
  maskError: string | null;
  prefixError: string | null;
  watchError: string | null;
  applyFilterPatch: (patch: Parameters<typeof updateMiniAppFilters>[0]) => void;
  handleCheckOne: (e: FormEvent) => Promise<void>;
  handleLock: (username: string) => void;
  handleAddWatch: (username: string) => void;
  handleRemoveWatch: (username: string) => void;
  handleCheckWatchAll: () => void;
  handleSkip: (username: string) => void;
  setStoriesCard: (card: { username: string; ton: number; note: string } | null) => void;
  isAdmin: boolean;
  adminTarget: string;
  setAdminTarget: (val: string) => void;
  adminDays: string;
  setAdminDays: (val: string) => void;
  adminPlanName: string;
  setAdminPlanName: (val: string) => void;
  adminKeyDays: string;
  setAdminKeyDays: (val: string) => void;
  adminKeyUses: string;
  setAdminKeyUses: (val: string) => void;
  generatedKey: string | null;
  copiedGenerated: boolean;
  adminBroadcastText: string;
  setAdminBroadcastText: (val: string) => void;
  adminBroadcastAud: BroadcastAudience;
  setAdminBroadcastAud: (val: BroadcastAudience) => void;
  grantFormError: string | null;
  keyFormError: string | null;
  broadcastFormError: string | null;
  handleAdminGrant: (e: FormEvent) => Promise<void>;
  handleAdminBroadcast: (e: FormEvent) => Promise<void>;
  handleAdminGenKey: (e: FormEvent) => Promise<void>;
  setCopiedGenerated: (val: boolean) => void;
  handleAdminQuickGrant: (id: string, days: number, name?: string) => void;
  handleAdminRevoke: (id: string) => void;
  tabItems: MiniAppTabItem[];
  tgAccent: string;
  paySheetOpen: boolean;
  notificationsOpen: boolean;
  alerts: RealAlertItem[];
  detailLot: SheetLotPayload | null;
  storiesCard: { username: string; ton: number; note: string } | null;
  onStoriesCopied: (msg: string) => void;
  spotlightOpen: boolean;
  handleSpotlightLookup: (query: string, signal?: AbortSignal) => Promise<SpotlightResult | null>;
}

function MiniAppShellContent({
  theme,
  isDark,
  tokens,
  state,
  displayFullName,
  greeting,
  avatarUrl,
  lang,
  copy,
  alertCount,
  previewUserId,
  setPreviewUserId,
  onExitPreview,
  setNotificationsOpen,
  setSpotlightOpen,
  toggleLanguage,
  toggleTheme,
  hasAccess,
  currentTab,
  setActiveTab,
  trialSearchesLeft,
  subscriptionCardsNode,
  prefersReduced,
  canSearch,
  busy,
  keyboardOpen,
  pendingActions,
  copiedGem,
  copiedRef,
  handleFindPack,
  setPaySheetOpen,
  handleSave,
  copyUsername,
  setDetailLot,
  copyReferral,
  checkWord,
  setCheckWord,
  checkedCard,
  maskInput,
  setMaskInput,
  prefixInput,
  setPrefixInput,
  watchInput,
  setWatchInput,
  checkError,
  maskError,
  prefixError,
  watchError,
  applyFilterPatch,
  handleCheckOne,
  handleLock,
  handleAddWatch,
  handleRemoveWatch,
  handleCheckWatchAll,
  handleSkip,
  setStoriesCard,
  isAdmin,
  adminTarget,
  setAdminTarget,
  adminDays,
  setAdminDays,
  adminPlanName,
  setAdminPlanName,
  adminKeyDays,
  setAdminKeyDays,
  adminKeyUses,
  setAdminKeyUses,
  generatedKey,
  copiedGenerated,
  adminBroadcastText,
  setAdminBroadcastText,
  adminBroadcastAud,
  setAdminBroadcastAud,
  grantFormError,
  keyFormError,
  broadcastFormError,
  handleAdminGrant,
  handleAdminBroadcast,
  handleAdminGenKey,
  setCopiedGenerated,
  handleAdminQuickGrant,
  handleAdminRevoke,
  tabItems,
  tgAccent,
  paySheetOpen,
  notificationsOpen,
  alerts,
  detailLot,
  storiesCard,
  onStoriesCopied,
  spotlightOpen,
  handleSpotlightLookup,
}: MiniAppShellContentProps) {
  const { getScrollY, scrollToY } = useSmoothScroll();
  const { isLite } = useGlassPerformanceTier();
  const activeTabRef = useRef<MiniTab>(currentTab);
  const scrollPositionsRef = useRef<Partial<Record<MiniTab, number>>>({});
  const prevTabForRestoreRef = useRef<MiniTab>(currentTab);
  activeTabRef.current = currentTab;
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  const selectTab = (nextTab: MiniTab) => {
    if (activeTabRef.current === nextTab) return;
    scrollPositionsRef.current[activeTabRef.current] = getScrollY();
    const prevIdx = tabItems.findIndex((t) => t.id === activeTabRef.current);
    const nextIdx = tabItems.findIndex((t) => t.id === nextTab);
    if (prevIdx !== -1 && nextIdx !== -1) {
      setSlideDir(nextIdx > prevIdx ? 1 : -1);
    }
    activeTabRef.current = nextTab;
    triggerTelegramHaptic('selection');
    setActiveTab(nextTab);
  };

  useEffect(() => {
    if (prevTabForRestoreRef.current === currentTab) return;
    scrollPositionsRef.current[prevTabForRestoreRef.current] = getScrollY();
    prevTabForRestoreRef.current = currentTab;
    const savedY = scrollPositionsRef.current[currentTab] ?? 0;
    const raf = window.requestAnimationFrame(() => {
      scrollToY(savedY, true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [currentTab, getScrollY, scrollToY]);

  // Axis-locked non-blocking touch swipe between Mini App tabs via @use-gesture/react
  const bindSwipe = useDrag(
    ({ last, movement: [mx], velocity: [vx], direction: [dx], event }) => {
      if (!last) return;
      const target = event?.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, button, a, [role="button"], [data-no-swipe="true"]',
        )
      ) {
        return;
      }
      if (Math.abs(mx) > 56 || (Math.abs(mx) > 24 && vx > 0.35)) {
        const curIdx = tabItems.findIndex((t) => t.id === activeTabRef.current);
        if (curIdx === -1) return;
        const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
        if (nextIdx >= 0 && nextIdx < tabItems.length) {
          selectTab(tabItems[nextIdx].id);
        }
      }
    },
    {
      axis: 'lock',
      filterTaps: true,
      pointer: { touch: true },
      threshold: 14,
    },
  );

  return (
    <div
      data-theme={theme}
      className={`ios-miniapp-root ${isLite ? 'lg-perf-lite' : ''} relative min-h-screen ${tokens.rootBg} pt-safe ${
        keyboardOpen ? 'pb-6' : 'pb-24 sm:pb-28'
      } overflow-x-hidden`}
    >
      <LiquidGlassFilterDefs />
      <LiquidAmbientCanvas isDark={isDark} lite={isLite} />

      <div className="relative z-10 max-w-md md:max-w-3xl lg:max-w-5xl mx-auto px-3.5 sm:px-5 pt-3 space-y-4">
        <MiniAppHeader
          state={state}
          displayFullName={displayFullName}
          greeting={greeting}
          avatarUrl={avatarUrl}
          lang={lang}
          copy={copy}
          tokens={tokens}
          alertCount={alertCount}
          previewUserId={previewUserId}
          onChangePreviewUser={setPreviewUserId}
          onExitPreview={onExitPreview}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenSpotlight={() => setSpotlightOpen(true)}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
        />

        {/* Paywall section when user does not have active subscription */}
        {!hasAccess && currentTab !== 'home' && (
          <section className={`p-4 sm:p-5 space-y-3 ${tokens.cardCls}`}>
            <div className="min-w-0">
              <h2 className="ios-title text-sm font-bold">
                {copy.paywallBannerTitle}
              </h2>
              <p className={`text-xs mt-0.5 ${tokens.mutedCls}`}>
                {trialSearchesLeft > 0
                  ? `${copy.paywallBannerTrialPrefix} ${trialSearchesLeft} ${copy.paywallBannerTrialSuffix}`
                  : copy.paywallBannerFull}
              </p>
            </div>
            {subscriptionCardsNode}
          </section>
        )}

        {/* Active Screen with axis-locked touch swipe */}
        <div {...bindSwipe()} style={{ touchAction: 'pan-y' }}>
          <motion.div
            key={`tab-${currentTab}`}
            initial={prefersReduced ? false : { opacity: 0, x: slideDir * 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, ease: IOS_EASE }}
          >
            {currentTab === 'home' && (
              <DashboardTab
                state={state}
                lang={lang}
                copy={copy}
                tokens={tokens}
                hasAccess={hasAccess}
                canSearch={canSearch}
                trialSearchesLeft={trialSearchesLeft}
                busy={busy}
                copiedGem={copiedGem}
                copiedRef={copiedRef}
                onHuntPack={() => void handleFindPack()}
                onOpenPaySheet={() => setPaySheetOpen(true)}
                onOpenSpotlight={() => setSpotlightOpen(true)}
                onSwitchTab={selectTab}
                onSaveGem={(u) => void handleSave(u)}
                onCopyGem={copyUsername}
                onInspectLot={setDetailLot}
                onCopyReferral={copyReferral}
              />
            )}

            {currentTab === 'search' && (
              <SearchTab
                state={state}
                copy={copy}
                tokens={tokens}
                hasAccess={hasAccess}
                canSearch={canSearch}
                trialSearchesLeft={trialSearchesLeft}
                busy={busy}
                checkWord={checkWord}
                onChangeCheckWord={setCheckWord}
                checkedCard={checkedCard}
                maskInput={maskInput}
                onChangeMaskInput={setMaskInput}
                prefixInput={prefixInput}
                onChangePrefixInput={setPrefixInput}
                watchInput={watchInput}
                onChangeWatchInput={setWatchInput}
                copiedRef={copiedRef}
                maskError={maskError}
                prefixError={prefixError}
                checkError={checkError}
                watchError={watchError}
                pendingActions={pendingActions}
                onFindPack={() => void handleFindPack()}
                onApplyFilterPatch={(patch) => void applyFilterPatch(patch)}
                onOpenSpotlight={() => setSpotlightOpen(true)}
                onCheckOne={handleCheckOne}
                onSave={(u) => void handleSave(u)}
                onLock={(u) => void handleLock(u)}
                onAddWatch={(u) => void handleAddWatch(u)}
                onRemoveWatch={(u) => void handleRemoveWatch(u)}
                onCheckWatchAll={() => void handleCheckWatchAll()}
                onCopyReferral={copyReferral}
              />
            )}

            {currentTab === 'free' && (
              <GemsTab
                state={state}
                copy={copy}
                tokens={tokens}
                copiedGem={copiedGem}
                pendingActions={pendingActions}
                onSave={(u) => void handleSave(u)}
                onCopy={copyUsername}
                onSkip={(u) => void handleSkip(u)}
                onLock={(u) => void handleLock(u)}
                onInspect={setDetailLot}
                onShareStory={setStoriesCard}
              />
            )}

            {currentTab === 'bids' && (
              <BidsTab
                state={state}
                copy={copy}
                tokens={tokens}
                busy={busy}
                onCheckWatchAll={() => void handleCheckWatchAll()}
                onInspect={setDetailLot}
              />
            )}

            {currentTab === 'saved' && (
              <SavedTab
                state={state}
                copy={copy}
                tokens={tokens}
                copiedGem={copiedGem}
                onCopy={copyUsername}
                onShareStory={setStoriesCard}
              />
            )}

            {currentTab === 'admin' && isAdmin && (
              <AdminTab
                state={state}
                copy={copy}
                tokens={tokens}
                busy={busy}
                adminTarget={adminTarget}
                onChangeAdminTarget={setAdminTarget}
                adminDays={adminDays}
                onChangeAdminDays={setAdminDays}
                adminPlanName={adminPlanName}
                onChangeAdminPlanName={setAdminPlanName}
                adminKeyDays={adminKeyDays}
                onChangeAdminKeyDays={setAdminKeyDays}
                adminKeyUses={adminKeyUses}
                onChangeAdminKeyUses={setAdminKeyUses}
                generatedKey={generatedKey}
                copiedGenerated={copiedGenerated}
                adminBroadcastText={adminBroadcastText}
                onChangeAdminBroadcastText={setAdminBroadcastText}
                adminBroadcastAud={adminBroadcastAud}
                onChangeAdminBroadcastAud={setAdminBroadcastAud}
                grantFormError={grantFormError}
                keyFormError={keyFormError}
                broadcastFormError={broadcastFormError}
                onGrant={handleAdminGrant}
                onBroadcast={handleAdminBroadcast}
                onGenKey={handleAdminGenKey}
                onCopyGeneratedKey={() => {
                  if (!generatedKey) return;
                  triggerTelegramHaptic('light');
                  void navigator.clipboard?.writeText(generatedKey);
                  setCopiedGenerated(true);
                  window.setTimeout(() => setCopiedGenerated(false), 1500);
                }}
                onQuickGrant={(id, days, name) =>
                  void handleAdminQuickGrant(id, days, name)
                }
                onRevoke={(id) => void handleAdminRevoke(id)}
              />
            )}
          </motion.div>
        </div>
      </div>

      {/* Floating Apple Glass Tab Bar (hidden gracefully when mobile virtual keyboard opens) */}
      {!keyboardOpen && (
        <nav
          aria-label="Floating Tab Bar"
          className="fixed bottom-2.5 sm:bottom-3 inset-x-0 z-40 px-2.5 sm:px-4 pb-safe pointer-events-none"
        >
          <Tabs.Root
            value={currentTab}
            onValueChange={(value) => selectTab(value as MiniTab)}
          >
            <Tabs.List
              className={`pointer-events-auto max-w-lg mx-auto h-[54px] md:h-[60px] p-1 flex items-center gap-0.5 sm:gap-1 ${
                isDark ? 'ios-glass-bar-dark' : 'ios-glass-bar-light'
              }`}
            >
              {tabItems.map((tab) => {
                const active = currentTab === tab.id;
                const Icon = tab.icon;
                return (
                  <Tabs.Trigger
                    key={tab.id}
                    value={tab.id}
                    data-testid={`miniapp-tab-${tab.id}`}
                    onClick={() => selectTab(tab.id)}
                    className={`relative flex-1 min-w-0 min-h-[44px] h-full rounded-[999px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-[#536DFF]/70 ${
                      active
                        ? isDark
                          ? 'text-white'
                          : 'text-[#111113] font-semibold'
                        : isDark
                          ? 'text-white/55 hover:text-white/90'
                          : 'text-black/55 hover:text-black/90'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="floating-tab-pill"
                        transition={IOS_SPRING}
                        className={`absolute inset-0 rounded-[999px] ${
                          isDark
                            ? 'bg-white/[0.19] border border-white/[0.28] shadow-[0_4px_16px_rgba(83,109,255,0.20),inset_0_1px_0_rgba(255,255,255,0.34)]'
                            : 'bg-white/90 border border-black/[0.08] shadow-[0_4px_14px_rgba(18,28,64,0.10),inset_0_1px_0_rgba(255,255,255,1)]'
                        }`}
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-center">
                      <Icon
                        className="w-4 h-4"
                        style={active ? { color: tgAccent } : undefined}
                      />
                      {typeof tab.badge === 'number' && tab.badge > 0 && (
                        <span
                          className="ml-1 text-[10px] font-mono font-bold tabular-nums opacity-85"
                          style={active ? { color: tgAccent } : undefined}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </div>
                    <span className="relative z-10 text-[10px] font-semibold leading-none truncate max-w-full">
                      {tab.label}
                    </span>
                  </Tabs.Trigger>
                );
              })}
            </Tabs.List>
          </Tabs.Root>
        </nav>
      )}

      {/* Bottom Sheets & Modals */}
      <BottomSheet
        open={paySheetOpen}
        onClose={() => setPaySheetOpen(false)}
        title={copy.sheetPayTitle}
        subtitle={copy.sheetPaySub}
        isDark={isDark}
      >
        {subscriptionCardsNode}
      </BottomSheet>

      <NotificationsSheet
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        alerts={alerts}
        lang={lang}
        copy={copy}
        tokens={tokens}
        onJumpTab={selectTab}
      />

      <LotDetailSheet
        detailLot={detailLot}
        onClose={() => setDetailLot(null)}
        copy={copy}
        tokens={tokens}
        copiedGem={copiedGem}
        onSave={(u) => void handleSave(u)}
        onCopy={copyUsername}
        onWatch={(u) => void handleAddWatch(u)}
      />

      <StoriesSheet
        storiesCard={storiesCard}
        onClose={() => setStoriesCard(null)}
        onCopiedNotice={onStoriesCopied}
        copy={copy}
        tokens={tokens}
      />

      <AppleSpotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        isDark={isDark}
        onSearch={handleSpotlightLookup}
        onSave={(u) => void handleSave(u)}
        onWatch={(u) => void handleAddWatch(u)}
        onLock={(u) => void handleLock(u)}
        onShareStory={(lot) => setStoriesCard(lot)}
        primaryBtnCls={tokens.primaryBtnCls}
        subBtnCls={tokens.subBtnCls}
        positiveBtnCls={tokens.positiveBtnCls}
        dangerBtnCls={tokens.dangerBtnCls}
        lang={lang}
        copy={copy}
      />
    </div>
  );
}
