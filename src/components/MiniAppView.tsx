import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  Gem,
  LayoutDashboard,
  Search,
  Shield,
  TrendingDown,
} from 'lucide-react';
import {
  SmoothScrollProvider,
  useSmoothScroll,
} from './ui/SmoothScrollProvider';
import {
  activateMiniAppKey,
  addMiniAppWatch,
  checkMiniAppCryptoInvoice,
  checkMiniAppWatch,
  fetchMiniAppState,
  generateMiniAppAdminKey,
  grantMiniAppAdminSubscription,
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

const THEME_STORAGE_KEY = 'gem_hunter_miniapp_theme';
const LANG_STORAGE_KEY = 'gem_hunter_miniapp_lang';

export function MiniAppView({ onExitPreview }: { onExitPreview?: () => void }) {
  const tgWebApp = getTelegramWebApp();
  const initData = tgWebApp?.initData || '';
  const tgUser = tgWebApp?.initDataUnsafe?.user;
  const tgTheme = tgWebApp?.themeParams;
  const prefersReduced = useReducedMotion();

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
  const [activeTab, setActiveTab] = useState<MiniTab>('home');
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

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkedCard, setCheckedCard] = useState<{
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    note: string;
  } | null>(null);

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
  ]);

  useTelegramBackButton(hasOpenOverlay || activeTab !== 'home', handleTelegramBack);

  const loadState = async (overrideUserId?: string) => {
    try {
      const next = await fetchMiniAppState(
        initData,
        initData ? undefined : overrideUserId ?? previewUserId,
      );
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
      setError(err instanceof Error ? err.message : 'Failed to load Mini App');
    }
  };

  useEffect(() => {
    void loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewUserId]);

  const handleSpotlightLookup = async (
    query: string,
  ): Promise<SpotlightResult | null> => {
    try {
      const res = await runMiniAppCheck(
        query,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      return res.result;
    } catch {
      return null;
    }
  };

  const applyFilterPatch = async (
    patch: Parameters<typeof updateMiniAppFilters>[0],
  ) => {
    setError(null);
    triggerTelegramHaptic('light');
    try {
      const res = await updateMiniAppFilters(
        patch,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setPrefixInput(res.state.personalFilter?.prefix || '');
      setMaskInput(res.state.personalFilter?.mask || '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update filters',
      );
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

  const handleFindPack = async () => {
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runMiniAppFind(
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (res.found.length > 0) {
        triggerTelegramHaptic('success');
        setNotice(
          lang === 'en'
            ? `Found available gems: ${res.found.length}`
            : `Найдено свободных юзов: ${res.found.length}`,
        );
        setActiveTab('free');
      } else if (res.warning) {
        setNotice(res.warning);
      } else {
        setNotice(
          lang === 'en'
            ? `Scanned ${res.checked} — none available in batch`
            : `Проверено ${res.checked} — не найдено в пачке`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOne = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerTelegramHaptic('light');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runMiniAppCheck(
        checkWord,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setCheckedCard(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check error');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (username: string) => {
    triggerTelegramHaptic('success');
    setError(null);
    try {
      const res = await saveMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setNotice(
        res.alreadySaved
          ? `@${username} ${lang === 'en' ? 'is already saved' : 'уже в сохранённых'}`
          : `@${username} ${lang === 'en' ? 'saved!' : 'сохранён в подборку'}`,
      );
      if (checkedCard?.username === username) setCheckedCard(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save error');
    }
  };

  const handleSkip = async (username: string) => {
    triggerTelegramHaptic('light');
    setError(null);
    try {
      const res = await skipMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Skip error');
    }
  };

  const handleLock = async (username: string) => {
    triggerTelegramHaptic('medium');
    setError(null);
    try {
      const res = await lockMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (checkedCard?.username === username) setCheckedCard(null);
      setNotice(
        lang === 'en'
          ? `@${username} marked as TG restricted & hidden`
          : `@${username} отмечен как ограниченный Telegram и скрыт`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  const handlePayStars = async (tariff?: TariffPlan) => {
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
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
            setNotice(
              lang === 'en'
                ? 'Telegram Stars paid! Subscription active.'
                : 'Оплата Stars прошла! Подписка активирована.',
            );
            void loadState();
          }
        });
      } else if (res.previewPaid && res.state) {
        triggerTelegramHaptic('success');
        setState(res.state);
        setPaySheetOpen(false);
        const days = res.tariff?.durationDays || tariff?.durationDays || 30;
        const stars = res.tariff?.starsPrice || tariff?.starsPrice || 150;
        setNotice(
          lang === 'en'
            ? `Test payment ${stars} ⭐ complete! Active for ${days}d.`
            : `Тестовая оплата ${stars} ⭐ выполнена! Подписка активна на ${days} дн.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invoice error');
    } finally {
      setBusy(false);
    }
  };

  const handlePayCrypto = async (plan: TariffPlan) => {
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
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
      setNotice(`${copy.cryptoCreatedToast} ${res.invoice.amountUsdt} USDT`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '@CryptoBot error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCrypto = async (forceSimulatedPaid = false) => {
    if (!pendingCrypto) return;
    triggerTelegramHaptic('light');
    setBusy(true);
    setError(null);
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
        setNotice(copy.cryptoPaidToast);
      } else {
        setNotice(copy.cryptoPendingToast);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check invoice error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddWatch = async (username: string) => {
    triggerTelegramHaptic('light');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await addMiniAppWatch(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setWatchInput('');
      const clean = username.replace(/^@+/, '').toLowerCase();
      setNotice(
        res.alreadyExists
          ? `@${clean} ${lang === 'en' ? 'already in Sniper' : 'уже в снайпере'}`
          : `@${clean} ${lang === 'en' ? 'added to Sniper' : 'добавлен в снайпер'}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Watch error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveWatch = async (username: string) => {
    triggerTelegramHaptic('light');
    setError(null);
    try {
      const res = await removeMiniAppWatch(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove watch error');
    }
  };

  const handleCheckWatchAll = async () => {
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await checkMiniAppWatch(
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setNotice(
        lang === 'en'
          ? `Sniper scanned ${res.checkedCount} handles, hot alerts: ${res.alertsCount}`
          : `Снайпер проверил ${res.checkedCount} юз., горячих: ${res.alertsCount}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Watch scan error');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyCode.trim()) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await activateMiniAppKey(
        keyCode.trim(),
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (res.ok) {
        triggerTelegramHaptic('success');
        setKeyCode('');
        setPaySheetOpen(false);
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Key error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTarget.trim()) {
      setError(
        lang === 'en'
          ? 'Enter @username or Telegram ID'
          : 'Укажите @username или Telegram ID',
      );
      return;
    }
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const days = Math.max(1, Number(adminDays) || 7);
      const res = await grantMiniAppAdminSubscription(
        {
          target: adminTarget.trim(),
          days,
          planName: adminPlanName.trim() || undefined,
        },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setNotice(res.message);
      setAdminTarget('');
      setAdminPlanName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grant error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminGenKey = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const durationDays = Math.max(1, Number(adminKeyDays) || 7);
      const maxUses = Math.max(1, Number(adminKeyUses) || 1);
      const res = await generateMiniAppAdminKey(
        { durationDays, maxUses },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setGeneratedKey(res.key.code);
      setNotice(
        lang === 'en'
          ? `Key for ${durationDays >= 3650 ? 'lifetime' : `${durationDays}d`} created`
          : `Ключ на ${durationDays >= 3650 ? 'навсегда' : `${durationDays} дн.`} создан`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Key generation error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminBroadcastText.trim()) return;
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await sendMiniAppAdminBroadcast(
        { message: adminBroadcastText.trim(), audience: adminBroadcastAud },
        initData,
        initData ? undefined : previewUserId,
      );
      setNotice(res.message);
      setAdminBroadcastText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Broadcast error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminQuickGrant = async (
    targetId: string,
    days: number,
    planName?: string,
  ) => {
    triggerTelegramHaptic('light');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await grantMiniAppAdminSubscription(
        { target: targetId, days, planName },
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grant error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminRevoke = async (targetId: string) => {
    triggerTelegramHaptic('medium');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await revokeMiniAppAdminSubscription(
        targetId,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      setNotice(
        lang === 'en' ? 'Subscription revoked' : 'Подписка пользователя отозвана',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revoke error');
    } finally {
      setBusy(false);
    }
  };

  const copyUsername = (username: string) => {
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(`@${username}`);
    setCopiedGem(username);
    window.setTimeout(
      () => setCopiedGem((prev) => (prev === username ? null : prev)),
      1400,
    );
  };

  const copyReferral = () => {
    if (!state?.referral?.link) return;
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(state.referral.link);
    setCopiedRef(true);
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
    void handleFindPack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSearch, previewUserId]);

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
        className={`ios-miniapp-root min-h-screen ${tokens.rootBg} px-4 pt-6 pb-20`}
      >
        <div className="max-w-md lg:max-w-5xl mx-auto space-y-4">
          <div className={`p-5 ${tokens.cardCls} space-y-3`}>
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-full ios-shimmer ${
                  isDark ? 'bg-white/10' : 'bg-black/8'
                }`}
              />
              <div className="flex-1 space-y-2">
                <div
                  className={`h-4 w-36 rounded-full ios-shimmer ${
                    isDark ? 'bg-white/10' : 'bg-black/8'
                  }`}
                />
                <div
                  className={`h-3 w-48 rounded-full ios-shimmer ${
                    isDark ? 'bg-white/10' : 'bg-black/8'
                  }`}
                />
              </div>
            </div>
          </div>
          <LiquidSkeleton isDark={isDark} rows={3} />
          <p className={`text-center text-xs font-medium ${tokens.mutedCls}`}>
            {copy.loading}
          </p>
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
      onChangeKeyCode={setKeyCode}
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
        error={error}
        notice={notice}
        canSearch={canSearch}
        busy={busy}
        copiedGem={copiedGem}
        copiedRef={copiedRef}
        handleFindPack={() => void handleFindPack()}
        setPaySheetOpen={setPaySheetOpen}
        handleSave={(u) => void handleSave(u)}
        copyUsername={copyUsername}
        setDetailLot={setDetailLot}
        copyReferral={copyReferral}
        checkWord={checkWord}
        setCheckWord={setCheckWord}
        checkedCard={checkedCard}
        maskInput={maskInput}
        setMaskInput={setMaskInput}
        prefixInput={prefixInput}
        setPrefixInput={setPrefixInput}
        watchInput={watchInput}
        setWatchInput={setWatchInput}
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
        setAdminTarget={setAdminTarget}
        adminDays={adminDays}
        setAdminDays={setAdminDays}
        adminPlanName={adminPlanName}
        setAdminPlanName={setAdminPlanName}
        adminKeyDays={adminKeyDays}
        setAdminKeyDays={setAdminKeyDays}
        adminKeyUses={adminKeyUses}
        setAdminKeyUses={setAdminKeyUses}
        generatedKey={generatedKey}
        copiedGenerated={copiedGenerated}
        adminBroadcastText={adminBroadcastText}
        setAdminBroadcastText={setAdminBroadcastText}
        adminBroadcastAud={adminBroadcastAud}
        setAdminBroadcastAud={setAdminBroadcastAud}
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
        setNotice={setNotice}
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
  error: string | null;
  notice: string | null;
  canSearch: boolean;
  busy: boolean;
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
  setNotice: (msg: string | null) => void;
  spotlightOpen: boolean;
  handleSpotlightLookup: (query: string) => Promise<SpotlightResult | null>;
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
  error,
  notice,
  canSearch,
  busy,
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
  setNotice,
  spotlightOpen,
  handleSpotlightLookup,
}: MiniAppShellContentProps) {
  const { scrollToTop } = useSmoothScroll();
  const activeTabRef = useRef<MiniTab>(currentTab);
  activeTabRef.current = currentTab;

  const selectTab = (nextTab: MiniTab) => {
    if (activeTabRef.current === nextTab) return;
    activeTabRef.current = nextTab;
    triggerTelegramHaptic('selection');
    setActiveTab(nextTab);
    scrollToTop();
  };

  return (
    <div
      data-theme={theme}
      className={`ios-miniapp-root relative min-h-screen ${tokens.rootBg} pt-safe pb-22 sm:pb-28 overflow-x-hidden`}
    >
      <LiquidGlassFilterDefs />
      <LiquidAmbientCanvas isDark={isDark} />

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

        {/* Toast / Status Feedback */}
        <AnimatePresence>
          {error && (
            <motion.p
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: IOS_EASE }}
              role="alert"
              className={`rounded-[18px] px-4 py-3 text-xs font-semibold border backdrop-blur-xl ${
                isDark
                  ? 'text-red-200 bg-red-500/18 border-red-400/35'
                  : 'text-red-700 bg-red-50/90 border-red-200'
              }`}
            >
              {error}
            </motion.p>
          )}
          {notice && (
            <motion.p
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: IOS_EASE }}
              className={`rounded-[18px] px-4 py-3 text-xs font-semibold border backdrop-blur-xl ${
                isDark
                  ? 'text-emerald-200 bg-emerald-500/18 border-emerald-400/35'
                  : 'text-emerald-800 bg-emerald-50/90 border-emerald-200'
              }`}
            >
              {notice}
            </motion.p>
          )}
        </AnimatePresence>

        {/* Active Screen */}
        <motion.div
          key={`tab-${currentTab}`}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: IOS_EASE }}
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
                onSwitchTab={setActiveTab}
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

      {/* Floating Apple Glass Tab Bar (@radix-ui/react-tabs + Motion layout pill) */}
      <nav
        aria-label="Floating Tab Bar"
        className="fixed bottom-2.5 sm:bottom-3 inset-x-0 z-40 px-2.5 sm:px-4 pb-safe pointer-events-none"
      >
        <Tabs.Root
          value={currentTab}
          onValueChange={(value) => selectTab(value as MiniTab)}
        >
          <Tabs.List
            className={`pointer-events-auto max-w-lg mx-auto h-[50px] md:h-[58px] p-1 flex items-center gap-0.5 sm:gap-1 ${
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
                  className={`relative flex-1 min-w-0 h-full rounded-[999px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-[#536DFF]/70 ${
                    active
                      ? isDark
                        ? 'text-white'
                        : 'text-[#111113] font-semibold'
                      : isDark
                        ? 'text-white/50 hover:text-white/85'
                        : 'text-black/50 hover:text-black/85'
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
        onJumpTab={setActiveTab}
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
        onCopiedNotice={(msg) => setNotice(msg)}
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
