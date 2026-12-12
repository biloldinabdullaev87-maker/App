import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Gem,
  Gift,
  Globe,
  KeyRound,
  Megaphone,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingDown,
  Users,
} from 'lucide-react';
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
  type FragmentTrackerItem,
  type MiniAppState,
} from '../api';
import type {
  BotLang,
  BroadcastAudience,
  TariffPlan,
  UsernameLengthMode,
  UsernamePattern,
} from '../bot/types';
import {
  AnimatedCounter,
  BottomSheet,
  FragmentSparkline,
  IOS_EASE,
  IOS_SPRING,
  LiquidSkeleton,
  triggerTelegramHaptic,
} from './miniapp/iosMotion';
import { getMiniAppCopy, resolveInitialMiniAppLang } from './miniapp/miniAppCopy';
import { AppleSpotlight, type SpotlightResult } from './miniapp/AppleSpotlight';

interface TelegramUserUnsafe {
  id?: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  button_color?: string;
  accent_text_color?: string;
}

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUserUnsafe;
  };
  themeParams?: TelegramThemeParams;
  colorScheme?: 'light' | 'dark';
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  openInvoice?: (
    url: string,
    cb?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void,
  ) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

type MiniTab = 'search' | 'free' | 'bids' | 'saved' | 'admin';

const THEME_STORAGE_KEY = 'gem_hunter_miniapp_theme';
const LANG_STORAGE_KEY = 'gem_hunter_miniapp_lang';

type SheetLotPayload =
  | {
      kind: 'gem';
      username: string;
      ton: number;
      isWord: boolean;
      status: 'free' | 'taken' | 'fragment' | 'locked';
      note: string;
      tracker?: FragmentTrackerItem | null;
    }
  | {
      kind: 'tracker';
      tracker: FragmentTrackerItem;
    };

function rarityBadge(
  ton: number,
  isDark: boolean,
  copy: ReturnType<typeof getMiniAppCopy>,
) {
  if (ton >= 40) {
    return {
      label: `🔥 ${copy.rarityTop}`,
      cls: isDark
        ? 'bg-white/[0.12] text-amber-300 border-amber-400/30 backdrop-blur-md'
        : 'bg-black/[0.05] text-amber-900 border-amber-400/40 backdrop-blur-md',
    };
  }
  if (ton >= 15) {
    return {
      label: `✨ ${copy.rarityRare}`,
      cls: isDark
        ? 'bg-white/[0.10] text-indigo-300 border-indigo-400/30 backdrop-blur-md'
        : 'bg-black/[0.05] text-indigo-900 border-indigo-400/40 backdrop-blur-md',
    };
  }
  return {
    label: `💎 ${copy.rarityGem}`,
    cls: isDark
      ? 'bg-white/[0.08] text-emerald-300 border-emerald-400/30 backdrop-blur-md'
      : 'bg-black/[0.05] text-emerald-900 border-emerald-400/40 backdrop-blur-md',
  };
}

function isPalindromeWord(u: string): boolean {
  return u.length >= 5 && u === [...u].reverse().join('');
}

export function MiniAppView({ onExitPreview }: { onExitPreview?: () => void }) {
  const tgWebApp =
    typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
  const initData = tgWebApp?.initData || '';
  const tgUser = tgWebApp?.initDataUnsafe?.user;
  const tgTheme = tgWebApp?.themeParams;

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return tgWebApp?.colorScheme === 'dark' ? 'dark' : 'dark';
  });
  const isDark = theme === 'dark';

  const [lang, setLang] = useState<BotLang>(() =>
    resolveInitialMiniAppLang(tgUser?.language_code),
  );
  const copy = useMemo(() => getMiniAppCopy(lang), [lang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    try {
      const bg = isDark ? '#000000' : '#F2F2F7';
      tgWebApp?.setHeaderColor?.(bg);
      tgWebApp?.setBottomBarColor?.(bg);
    } catch {
      // ignore outside Telegram
    }
  }, [theme, isDark, tgWebApp]);

  useEffect(() => {
    tgWebApp?.ready?.();
    tgWebApp?.expand?.();
  }, [tgWebApp]);

  const [previewUserId, setPreviewUserId] = useState<string>('100200301');
  const [state, setState] = useState<MiniAppState | null>(null);
  const [activeTab, setActiveTab] = useState<MiniTab>('search');
  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [detailLot, setDetailLot] = useState<SheetLotPayload | null>(null);
  const [storiesCard, setStoriesCard] = useState<{
    username: string;
    ton: number;
    note: string;
  } | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  const handleSpotlightLookup = async (query: string): Promise<SpotlightResult | null> => {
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

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 140], [0, -14]);
  const heroScale = useTransform(scrollY, [0, 140], [1, 0.97]);
  const heroOpacity = useTransform(scrollY, [0, 160], [1, 0.88]);

  const tgAccent = tgTheme?.accent_text_color || tgTheme?.button_color || '#0A84FF';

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
          : `🎯 @${clean} ${lang === 'en' ? 'added to Sniper' : 'добавлен в снайпер'}`,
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

  const rootBg = isDark ? 'bg-[#000000] text-white' : 'bg-[#F5F5F7] text-[#111113]';
  const cardCls = isDark ? 'ios-card-dark' : 'ios-card-light';
  const mutedCls = isDark ? 'text-white/55' : 'text-black/50';
  const inputCls = isDark
    ? 'bg-white/[0.06] border-white/[0.12] text-white placeholder:text-white/35 focus:border-white/30 focus:bg-white/[0.09] focus:outline-none backdrop-blur-xl'
    : 'bg-black/[0.04] border-black/[0.08] text-black placeholder:text-black/40 focus:border-black/25 focus:bg-black/[0.06] focus:outline-none backdrop-blur-xl';

  // APPLE TRANSLUCENT BUTTONS:
  // Dark Theme: White, but not completely white ("белые, но не полностью")
  // Light Theme: Dark, but not completely dark ("тёмные, но не полные")
  const primaryBtnCls = isDark
    ? 'bg-white/[0.18] hover:bg-white/[0.26] active:bg-white/[0.22] text-white border border-white/[0.22] backdrop-blur-2xl shadow-[0_8px_28px_rgba(255,255,255,0.06)]'
    : 'bg-black/[0.76] hover:bg-black/[0.86] active:bg-black/[0.80] text-white border border-black/10 backdrop-blur-2xl shadow-[0_8px_24px_rgba(0,0,0,0.12)]';

  const subBtnCls = isDark
    ? 'bg-white/[0.08] hover:bg-white/[0.14] active:bg-white/[0.11] text-white/90 border border-white/[0.12] backdrop-blur-2xl'
    : 'bg-black/[0.06] hover:bg-black/[0.10] active:bg-black/[0.08] text-black border border-black/[0.08] backdrop-blur-2xl';

  const activeBtnCls = isDark
    ? 'bg-white/[0.24] text-white border border-white/[0.30] shadow-[0_4px_20px_rgba(255,255,255,0.08)] backdrop-blur-2xl'
    : 'bg-black/[0.78] text-white border border-black/15 shadow-[0_4px_16px_rgba(0,0,0,0.12)] backdrop-blur-2xl';

  const positiveBtnCls = isDark
    ? 'bg-white/[0.18] hover:bg-white/[0.25] text-emerald-300 border border-emerald-400/30 backdrop-blur-2xl'
    : 'bg-black/[0.75] hover:bg-black/[0.85] text-emerald-300 border border-black/12 backdrop-blur-2xl';

  const dangerBtnCls = isDark
    ? 'bg-white/[0.08] hover:bg-white/[0.14] text-red-300 border border-red-400/20 backdrop-blur-2xl'
    : 'bg-black/[0.06] hover:bg-black/[0.10] text-red-600 border border-black/[0.08] backdrop-blur-2xl';

  if (!state) {
    return (
      <div
        data-theme={theme}
        className={`ios-miniapp-root min-h-screen ${rootBg} px-4 pt-6 pb-20`}
      >
        <div className="max-w-md lg:max-w-3xl mx-auto space-y-4">
          <div className={`p-5 ${cardCls} space-y-3`}>
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-full ios-shimmer ${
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
          <p className={`text-center text-xs font-medium ${mutedCls}`}>
            {copy.loading}
          </p>
        </div>
      </div>
    );
  }

  const isAdmin = state.user.role === 'admin';
  const currentTab: MiniTab =
    activeTab === 'admin' && !isAdmin ? 'search' : activeTab;

  const hasAccess =
    !state.settings.paywallEnabled || state.user.activeSubscription;
  const trialSearchesLeft = state.user.freeSearchesLeft || 0;
  const canSearch = hasAccess || trialSearchesLeft > 0;

  const tariffsList =
    state.tariffs && state.tariffs.length > 0
      ? state.tariffs
      : state.tariff
        ? [state.tariff]
        : [];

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

  const trackerItems = state.fragmentTracker || [];
  const bidAlerts = state.fragmentAlerts || [];

  const displayFirstName =
    tgUser?.first_name || state.user.firstName || state.user.username;
  const displayFullName = [tgUser?.first_name, tgUser?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim() || displayFirstName;
  const avatarInitials = displayFullName.slice(0, 2).toUpperCase();

  const tabItems: {
    id: MiniTab;
    label: string;
    badge?: number;
    icon: typeof Search;
  }[] = [
    { id: 'search', label: copy.tabs.search, icon: Search },
    {
      id: 'free',
      label: copy.tabs.free,
      badge: state.freeGems.length,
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
      badge: state.saved.length,
      icon: Bookmark,
    },
    ...(isAdmin ? [{ id: 'admin' as const, label: copy.tabs.admin, icon: Shield }] : []),
  ];

  const renderSubscriptionCards = () => (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {tariffsList.map((plan) => {
          const isPopular = plan.durationDays >= 30;
          const usdtVal =
            typeof plan.usdtPrice === 'number' && plan.usdtPrice > 0
              ? plan.usdtPrice
              : Math.max(0.5, Number((plan.starsPrice / 50).toFixed(2)));
          return (
            <div
              key={plan.id}
              className={`rounded-[20px] p-4 border transition-colors ${
                isPopular
                  ? isDark
                    ? 'bg-white/[0.08] border-white/[0.22] shadow-[0_4px_24px_rgba(255,255,255,0.04)]'
                    : 'bg-black/[0.04] border-black/[0.12] shadow-[0_4px_20px_rgba(0,0,0,0.04)]'
                  : isDark
                    ? 'bg-white/[0.04] border-white/[0.1]'
                    : 'bg-black/[0.02] border-black/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="text-sm font-semibold truncate">{plan.name}</div>
                <span
                  className={`ios-pill px-2.5 py-0.5 text-[11px] font-mono font-semibold ${
                    isDark ? 'bg-white/[0.10] text-white/80' : 'bg-black/[0.06] text-black/75'
                  }`}
                >
                  {plan.durationDays} {copy.daysUnit}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePayStars(plan)}
                  className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap border ${
                    isDark
                      ? 'bg-white/[0.12] hover:bg-white/[0.18] text-white border-white/20'
                      : 'bg-black/[0.08] hover:bg-black/[0.14] text-black border-black/10'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  {plan.starsPrice} {copy.payStarsSuffix}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePayCrypto(plan)}
                  className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                >
                  💎 {usdtVal} USDT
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
              ? 'bg-sky-500/15 border-sky-400/35'
              : 'bg-sky-50 border-sky-200'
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
                className={`ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold ${primaryBtnCls}`}
              >
                {copy.cryptoOpenBot}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmCrypto(true)}
                className={`ios-btn px-3.5 min-h-[40px] text-xs font-semibold disabled:opacity-50 ${primaryBtnCls}`}
              >
                💎 {copy.cryptoTestPay} ({pendingCrypto.amountUsdt} USDT)
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmCrypto(false)}
              className={`ios-btn px-3.5 min-h-[40px] text-xs font-semibold ${subBtnCls}`}
            >
              🔄 {copy.cryptoCheckPay}
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleActivateKey}
        className={`pt-3 border-t flex items-center gap-2 ${
          isDark ? 'border-white/10' : 'border-black/8'
        }`}
      >
        <label htmlFor="miniapp-key-input" className="sr-only">
          {copy.keyPlaceholder}
        </label>
        <input
          id="miniapp-key-input"
          type="text"
          value={keyCode}
          onChange={(e) => setKeyCode(e.target.value)}
          placeholder={copy.keyPlaceholder}
          className={`ios-btn flex-1 min-w-0 text-xs font-mono uppercase px-3.5 min-h-[44px] border ${inputCls}`}
        />
        <button
          type="submit"
          disabled={busy || !keyCode.trim()}
          aria-label={copy.keyActivateBtn}
          className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${subBtnCls}`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          {copy.keyActivateBtn}
        </button>
      </form>
    </div>
  );

  return (
    <div
      ref={scrollRef}
      data-theme={theme}
      style={{ '--tg-accent': tgAccent } as React.CSSProperties}
      className={`ios-miniapp-root relative min-h-screen transition-colors duration-300 ${rootBg} pb-28 overflow-x-hidden`}
    >
      {/* Subtle Apple ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 overflow-hidden"
      >
        <div
          className={`mx-auto max-w-2xl h-full blur-3xl opacity-35 ${
            isDark
              ? 'bg-[radial-gradient(ellipse_at_top,_rgba(10,132,255,0.45),_rgba(191,90,242,0.18)_45%,_transparent_75%)]'
              : 'bg-[radial-gradient(ellipse_at_top,_rgba(0,122,255,0.22),_rgba(94,92,230,0.12)_45%,_transparent_75%)]'
          }`}
        />
      </div>

      <div className="relative z-10 max-w-md lg:max-w-5xl mx-auto px-3.5 sm:px-5 pt-3.5 space-y-3.5">
        {/* Preview switcher outside Telegram */}
        {!state.verifiedTelegram && (
          <div
            className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${cardCls}`}
          >
            {onExitPreview ? (
              <button
                type="button"
                onClick={() => {
                  triggerTelegramHaptic('light');
                  onExitPreview();
                }}
                className="ios-btn inline-flex items-center gap-1 font-semibold px-2 py-1 text-[#0A84FF] whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {copy.panelBack}
              </button>
            ) : (
              <span className={`font-medium ${mutedCls}`}>{copy.previewLabel}</span>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="miniapp-preview-user" className="sr-only">
                Preview user
              </label>
              <select
                id="miniapp-preview-user"
                value={previewUserId}
                onChange={(e) => setPreviewUserId(e.target.value)}
                className={`ios-btn text-xs px-2.5 py-1.5 border max-w-[210px] ${inputCls}`}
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

        {/* Parallax Liquid Glass Profile Header */}
        <motion.header
          style={{ y: heroY, scale: heroScale, opacity: heroOpacity }}
          className={`p-4 sm:p-5 ${cardCls}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Telegram Profile Avatar */}
              <div className="relative shrink-0">
                {tgUser?.photo_url ? (
                  <img
                    src={tgUser.photo_url}
                    alt={displayFullName}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-white/25 shadow-md"
                  />
                ) : (
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${tgAccent}, #5E5CE6)`,
                    }}
                  >
                    {avatarInitials}
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: tgAccent }}
                >
                  {copy.heroEyebrow}
                </div>
                <h1 className="ios-title text-lg sm:text-xl font-bold leading-tight truncate">
                  {displayFullName}
                </h1>
                <p className={`text-xs mt-0.5 truncate ${mutedCls}`}>
                  @{state.user.username} · <AnimatedCounter value={eff.minTon} suffix="+ TON" /> ·{' '}
                  <AnimatedCounter
                    value={state.user.totalSearches}
                    suffix={` ${copy.searchesSuffix}`}
                  />
                </p>
              </div>
            </div>

            <div className="shrink-0 flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="miniapp-spotlight-toggle"
                  onClick={() => setSpotlightOpen(true)}
                  aria-label="Spotlight Search"
                  className={`ios-pill ios-btn inline-flex items-center justify-center w-8 h-8 text-[11px] font-semibold border ${
                    isDark
                      ? 'bg-white/[0.08] text-white border-white/[0.14] hover:bg-white/[0.14]'
                      : 'bg-black/[0.06] text-black border-black/[0.08] hover:bg-black/[0.10]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="miniapp-lang-toggle"
                  onClick={toggleLanguage}
                  aria-label="Switch RU / EN"
                  className={`ios-pill ios-btn inline-flex items-center gap-1 px-3 min-h-[32px] text-[11px] font-semibold border ${
                    isDark
                      ? 'bg-white/[0.08] text-white border-white/[0.14] hover:bg-white/[0.14]'
                      : 'bg-black/[0.06] text-black border-black/[0.08] hover:bg-black/[0.10]'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  {lang.toUpperCase()}
                </button>
                <button
                  type="button"
                  data-testid="miniapp-theme-toggle"
                  onClick={toggleTheme}
                  aria-label={isDark ? copy.themeLight : copy.themeDark}
                  className={`ios-pill ios-btn inline-flex items-center gap-1 px-3 min-h-[32px] text-[11px] font-semibold border ${
                    isDark
                      ? 'bg-white/[0.08] text-amber-300 border-white/[0.14] hover:bg-white/[0.14]'
                      : 'bg-black/[0.06] text-amber-700 border-black/[0.08] hover:bg-black/[0.10]'
                  }`}
                >
                  {isDark ? (
                    <Sun className="w-3.5 h-3.5" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isDark ? copy.themeLight : copy.themeDark}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => !hasAccess && setPaySheetOpen(true)}
                className={`ios-pill inline-flex items-center px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap border ${
                  hasAccess
                    ? isDark
                      ? 'bg-white/[0.10] text-emerald-300 border-emerald-400/30 cursor-default'
                      : 'bg-black/[0.05] text-emerald-800 border-emerald-400/30 cursor-default'
                    : isDark
                      ? 'bg-white/[0.08] text-amber-200 border-amber-400/30 hover:bg-white/[0.14]'
                      : 'bg-black/[0.05] text-amber-800 border-amber-400/30 hover:bg-black/[0.09]'
                }`}
              >
                {state.user.role === 'admin' ? (
                  `👑 ${copy.adminBadge}`
                ) : state.user.activeSubscription ? (
                  <>
                    🟢 <AnimatedCounter value={state.user.remainingDays} suffix={` ${copy.daysUnit}`} className="ml-1" />
                  </>
                ) : trialSearchesLeft > 0 ? (
                  `🎁 ${copy.trialBadge} ${trialSearchesLeft}`
                ) : (
                  `🔒 ${copy.unpaidBadge}`
                )}
              </button>
            </div>
          </div>
        </motion.header>

        {/* Unpaid compact Liquid Glass Upgrade Banner + Inline Paywall */}
        {!hasAccess && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: IOS_EASE }}
            className={`p-4 space-y-3 ${cardCls}`}
          >
            <div className="min-w-0">
              <h2 className="ios-title text-sm font-bold">
                {copy.paywallBannerTitle}
              </h2>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                {trialSearchesLeft > 0
                  ? `${copy.paywallBannerTrialPrefix} ${trialSearchesLeft} ${copy.paywallBannerTrialSuffix}`
                  : copy.paywallBannerFull}
              </p>
            </div>
            {renderSubscriptionCards()}
          </motion.section>
        )}

        {/* Toast / Status Alerts */}
        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: IOS_EASE }}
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
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: IOS_EASE }}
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

        {/* Main Tab Content with 60 FPS spring transitions */}
        <AnimatePresence mode="wait">
          {currentTab === 'search' && (
            <motion.div
              key="tab-search"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: IOS_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-3.5"
            >
              <div className="lg:col-span-6 space-y-3.5">
                {/* Quick Batch Search */}
                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ios-title text-base font-bold">
                      {copy.quickSearchTitle}
                    </h2>
                    <span className={`ios-pill px-2.5 py-0.5 text-[11px] font-mono ${subBtnCls}`}>
                      {copy.fromTon} {eff.minTon} TON
                      {eff.mask
                        ? ` · @${eff.mask}`
                        : eff.prefix
                          ? ` · @${eff.prefix}...`
                          : ''}
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>
                    {copy.quickSearchSub}
                  </p>
                  <button
                    type="button"
                    disabled={busy || !canSearch}
                    onClick={() => void handleFindPack()}
                    className={`ios-btn w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 text-sm font-semibold disabled:opacity-50 ${primaryBtnCls}`}
                  >
                    <Sparkles className="w-4 h-4 text-amber-200" />
                    {busy
                      ? copy.quickSearchBusy
                      : !hasAccess && trialSearchesLeft > 0
                        ? `${copy.quickSearchTrial} (${trialSearchesLeft})`
                        : copy.quickSearchBtn}
                  </button>
                  {busy && <LiquidSkeleton isDark={isDark} rows={1} />}
                </section>

                {/* Personal Smart Filters */}
                <section className={`p-4 space-y-3.5 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ios-title text-base font-bold flex items-center gap-1.5">
                      <SlidersHorizontal
                        className="w-4 h-4"
                        style={{ color: tgAccent }}
                      />
                      {copy.filtersTitle}
                    </h2>
                    <button
                      type="button"
                      onClick={() => void applyFilterPatch({ reset: true })}
                      className={`ios-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold ${subBtnCls}`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      {copy.filtersReset}
                    </button>
                  </div>

                  {/* Length Mode */}
                  <div>
                    <div className={`text-[11px] font-semibold mb-1.5 ${mutedCls}`}>
                      {copy.lengthLabel}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'any', label: copy.lenOpts.any },
                          { id: '5', label: copy.lenOpts['5'] },
                          { id: '6', label: copy.lenOpts['6'] },
                          { id: '7_8', label: copy.lenOpts['7_8'] },
                        ] as const
                      ).map((opt) => {
                        const active = (eff.lengthMode || 'any') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              void applyFilterPatch({ lengthMode: opt.id })
                            }
                            className={`ios-btn min-h-[38px] text-xs font-semibold ${
                              active ? activeBtnCls : subBtnCls
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Min TON */}
                  <div>
                    <div className={`text-[11px] font-semibold mb-1.5 ${mutedCls}`}>
                      {copy.minTonLabel}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[5, 10, 20, 40].map((val) => {
                        const active = eff.minTon === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              void applyFilterPatch({
                                minTon: pf.minTon === val ? null : val,
                              })
                            }
                            className={`ios-btn min-h-[38px] text-xs font-mono font-semibold ${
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
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'any', label: `🌐 ${copy.patterns.any}`, span: true },
                          { id: 'palindrome', label: `🔄 ${copy.patterns.palindrome}` },
                          { id: 'cvcvc', label: `🎵 ${copy.patterns.cvcvc}` },
                          { id: 'doubles', label: `👯 ${copy.patterns.doubles}` },
                          { id: 'rare_free', label: `🔤 ${copy.patterns.rare_free}` },
                        ] as const
                      ).map((opt) => {
                        const active = pf.pattern === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              void applyFilterPatch({ pattern: opt.id })
                            }
                            className={`ios-btn min-h-[38px] px-2.5 text-xs font-semibold text-left truncate ${
                              'span' in opt && opt.span ? 'col-span-2' : ''
                            } ${active ? activeBtnCls : subBtnCls}`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Toggles */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void applyFilterPatch({ wordsOnly: !eff.wordsOnly })
                      }
                      className={`ios-btn flex-1 min-h-[40px] px-3 text-xs font-semibold whitespace-nowrap ${
                        eff.wordsOnly
                          ? positiveBtnCls
                          : subBtnCls
                      }`}
                    >
                      📖 {copy.wordsOnlyLabel}: {eff.wordsOnly ? copy.on : copy.off}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void applyFilterPatch({ notifyOnFind: !pf.notifyOnFind })
                      }
                      className={`ios-btn inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold whitespace-nowrap ${
                        pf.notifyOnFind
                          ? activeBtnCls
                          : subBtnCls
                      }`}
                    >
                      {pf.notifyOnFind ? (
                        <Bell className="w-3.5 h-3.5" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5" />
                      )}
                      {copy.pushesLabel}: {pf.notifyOnFind ? copy.on : copy.off}
                    </button>
                  </div>

                  {/* Smart Mask */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void applyFilterPatch({ mask: maskInput });
                    }}
                    className="space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <label htmlFor="miniapp-mask" className="sr-only">
                        {copy.maskBtn}
                      </label>
                      <input
                        id="miniapp-mask"
                        type="text"
                        maxLength={8}
                        value={maskInput}
                        onChange={(e) => setMaskInput(e.target.value)}
                        placeholder={copy.maskPlaceholder}
                        className={`ios-btn flex-1 min-w-0 text-xs font-mono px-3.5 min-h-[42px] border ${inputCls}`}
                      />
                      <button
                        type="submit"
                        className={`ios-btn px-3.5 min-h-[42px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                      >
                        {copy.maskBtn}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['***io', '***ex', '***lux', '*oo**'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setMaskInput(preset);
                            void applyFilterPatch({ mask: preset });
                          }}
                          className={`ios-pill ios-btn px-2.5 py-1 text-[11px] font-mono font-semibold ${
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
                            setMaskInput('');
                            void applyFilterPatch({ mask: '' });
                          }}
                          className={`ios-pill ios-btn px-2.5 py-1 text-[11px] font-semibold ${dangerBtnCls}`}
                        >
                          {copy.maskClear}
                        </button>
                      )}
                    </div>
                  </form>

                  {/* Prefix */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void applyFilterPatch({ prefix: prefixInput });
                    }}
                    className="flex items-center gap-2"
                  >
                    <label htmlFor="miniapp-prefix" className="sr-only">
                      {copy.prefixBtn}
                    </label>
                    <input
                      id="miniapp-prefix"
                      type="text"
                      maxLength={3}
                      value={prefixInput}
                      onChange={(e) => setPrefixInput(e.target.value)}
                      placeholder={copy.prefixPlaceholder}
                      className={`ios-btn flex-1 min-w-0 text-xs font-mono px-3.5 min-h-[42px] border ${inputCls}`}
                    />
                    <button
                      type="submit"
                      className={`ios-btn px-3.5 min-h-[42px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                    >
                      {copy.prefixBtn}
                    </button>
                  </form>
                </section>

              </div>

              <div className="lg:col-span-6 space-y-3.5">
                {/* Check single username */}
                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ios-title text-base font-bold flex items-center gap-1.5">
                      <Search className="w-4 h-4 text-[#536DFF]" />
                      {copy.singleCheckTitle}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSpotlightOpen(true)}
                      className={`ios-pill ios-btn px-2.5 py-1 text-[11px] font-semibold ${subBtnCls}`}
                    >
                      Spotlight ⌘
                    </button>
                  </div>
                  <form onSubmit={handleCheckOne} className="flex items-center gap-2">
                    <label htmlFor="miniapp-check-word" className="sr-only">
                      {copy.singleCheckPlaceholder}
                    </label>
                    <input
                      id="miniapp-check-word"
                      type="text"
                      maxLength={10}
                      value={checkWord}
                      onChange={(e) => setCheckWord(e.target.value)}
                      placeholder={copy.singleCheckPlaceholder}
                      className={`ios-btn flex-1 min-w-0 text-sm font-mono px-3.5 min-h-[44px] border ${inputCls}`}
                    />
                    <button
                      type="submit"
                      disabled={busy || !canSearch || !checkWord.trim()}
                      className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                    >
                      <Search className="w-4 h-4" />
                      {copy.singleCheckBtn}
                    </button>
                  </form>

                  {checkedCard && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`pt-3 border-t space-y-2.5 ${
                        isDark ? 'border-white/10' : 'border-black/8'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-base">
                          @{checkedCard.username}
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums">
                          ≈ {checkedCard.ton} TON
                        </span>
                      </div>
                      <p className={`text-xs ${mutedCls}`}>{checkedCard.note}</p>
                      {checkedCard.status === 'free' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSave(checkedCard.username)}
                            className={`ios-btn flex-1 min-h-[42px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1 ${positiveBtnCls}`}
                          >
                            💎 {copy.saveBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleLock(checkedCard.username)}
                            className={`ios-btn inline-flex items-center gap-1 min-h-[42px] px-3 text-xs font-semibold ${dangerBtnCls}`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {copy.lockTgBtn}
                          </button>
                          <a
                            href={`https://t.me/${checkedCard.username}`}
                            target="_blank"
                            rel="noreferrer"
                            className={`ios-btn min-h-[42px] inline-flex items-center px-3.5 text-xs font-semibold ${subBtnCls}`}
                          >
                            t.me
                          </a>
                        </div>
                      ) : (
                        (checkedCard.status === 'taken' ||
                          checkedCard.status === 'fragment') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAddWatch(checkedCard.username)}
                            className={`ios-btn w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 text-xs font-semibold ${primaryBtnCls}`}
                          >
                            <Crosshair className="w-3.5 h-3.5" />
                            {copy.watchBtn}: @{checkedCard.username}
                          </button>
                        )
                      )}
                    </motion.div>
                  )}
                </section>

                {/* Sniper Watchlist */}
                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ios-title text-base font-bold flex items-center gap-1.5">
                      <Crosshair
                        className="w-4 h-4"
                        style={{ color: tgAccent }}
                      />
                      {copy.sniperTitle} ({(state.watchlist || []).length})
                    </h2>
                    <button
                      type="button"
                      disabled={busy || (state.watchlist || []).length === 0}
                      onClick={() => void handleCheckWatchAll()}
                      className={`ios-btn inline-flex items-center gap-1 px-3 min-h-[34px] text-[11px] font-semibold disabled:opacity-50 ${subBtnCls}`}
                    >
                      <RefreshCw className="w-3 h-3" />
                      {copy.sniperCheckBtn}
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!watchInput.trim()) return;
                      void handleAddWatch(watchInput.trim());
                    }}
                    className="flex items-center gap-2"
                  >
                    <label htmlFor="miniapp-watch-input" className="sr-only">
                      {copy.sniperPlaceholder}
                    </label>
                    <input
                      id="miniapp-watch-input"
                      type="text"
                      maxLength={12}
                      value={watchInput}
                      onChange={(e) => setWatchInput(e.target.value)}
                      placeholder={copy.sniperPlaceholder}
                      className={`ios-btn flex-1 min-w-0 text-xs font-mono px-3.5 min-h-[42px] border ${inputCls}`}
                    />
                    <button
                      type="submit"
                      disabled={busy || !watchInput.trim()}
                      className={`ios-btn px-3.5 min-h-[42px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                    >
                      {copy.sniperWatchBtn}
                    </button>
                  </form>

                  {state.watchlist && state.watchlist.length > 0 && (
                    <div
                      className={`divide-y ${
                        isDark ? 'divide-white/10' : 'divide-black/8'
                      }`}
                    >
                      {state.watchlist.map((w) => (
                        <div
                          key={w.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold">
                              @{w.username}
                            </span>
                            <span className={mutedCls}>
                              {w.lastStatus === 'free'
                                ? `🟢 ${copy.statusFree}`
                                : w.lastStatus === 'fragment'
                                  ? `🟣 ${copy.statusFragment}`
                                  : w.lastStatus === 'locked'
                                    ? `⛔ ${copy.statusLocked}`
                                    : w.lastStatus === 'taken'
                                      ? `🔴 ${copy.statusTaken}`
                                      : `⏳ ${copy.statusWait}`}
                            </span>
                            {typeof w.lastPriceTon === 'number' && (
                              <span className="ios-pill px-2 py-0.5 text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-400">
                                {w.lastPriceTon} TON
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemoveWatch(w.username)}
                            aria-label={`Remove @${w.username}`}
                            className={`ios-btn p-2 ${mutedCls} hover:text-red-500`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Referral Card */}
                {state.referral && (
                  <section className={`p-4 space-y-2.5 ${cardCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="ios-title text-base font-bold flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-emerald-500" />
                        {copy.referralTitle} (+{state.referral.bonusDays} {copy.daysUnit})
                      </h2>
                      <span className="text-xs font-mono font-semibold text-emerald-500 tabular-nums">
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
                        className={`ios-btn flex-1 min-w-0 text-xs font-mono px-3.5 min-h-[42px] border ${inputCls}`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          triggerTelegramHaptic('light');
                          void navigator.clipboard?.writeText(state.referral.link);
                          setCopiedRef(true);
                          window.setTimeout(() => setCopiedRef(false), 1500);
                        }}
                        className={`ios-btn inline-flex items-center gap-1 px-3.5 min-h-[42px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                      >
                        {copiedRef ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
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
                  </section>
                )}
              </div>
            </motion.div>
          )}

          {/* Tab 2: Free Gems */}
          {currentTab === 'free' && (
            <motion.div
              key="tab-free"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: IOS_EASE }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <span className={`text-xs font-semibold ${mutedCls}`}>
                  {copy.foundCount}:{' '}
                  <AnimatedCounter value={state.freeGems.length} />
                </span>
                <a
                  href="/api/export/pack"
                  download="gems-pack.txt"
                  className={`ios-pill ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[36px] text-xs font-semibold ${cardCls}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  {copy.exportPack}
                </a>
              </div>

              {state.freeGems.length === 0 ? (
                <div className={`p-8 text-center text-xs ${cardCls} ${mutedCls}`}>
                  {copy.noGemsEmpty}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {state.freeGems.map((gem) => {
                    const badge = rarityBadge(gem.estimateTon, isDark, copy);
                    const matchedTracker = trackerItems.find(
                      (t) =>
                        t.username === gem.username ||
                        t.similarHandles.includes(gem.username),
                    );
                    return (
                      <article
                        key={gem.username}
                        className={`ios-press-card p-4 space-y-3 ${cardCls}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              triggerTelegramHaptic('light');
                              setDetailLot({
                                kind: 'gem',
                                username: gem.username,
                                ton: gem.estimateTon,
                                isWord: gem.isWord,
                                status: gem.status,
                                note: gem.note,
                                tracker: matchedTracker || null,
                              });
                            }}
                            className="flex items-center gap-2 min-w-0 text-left"
                          >
                            <span className="font-mono font-bold text-base truncate">
                              @{gem.username}
                            </span>
                            <span
                              className={`ios-pill text-[10px] font-semibold px-2.5 py-0.5 border whitespace-nowrap ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </button>
                          <span className="font-mono text-sm font-bold tabular-nums whitespace-nowrap">
                            ≈ {gem.estimateTon} TON
                          </span>
                        </div>

                        <p className={`text-xs ${mutedCls}`}>
                          {gem.isWord ? `📖 ${copy.realWordTag}` : `🧬 ${copy.brandTag}`}{' '}
                          · {gem.username.length} {copy.lettersWord}
                          {isPalindromeWord(gem.username)
                            ? ` · 🔄 ${copy.palindromeTag}`
                            : ''}
                          {' · '}
                          {gem.note}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => void handleSave(gem.username)}
                            className={`ios-btn inline-flex items-center gap-1 px-3 min-h-[40px] text-xs font-semibold ${primaryBtnCls}`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            {copy.saveBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyUsername(gem.username)}
                            className={`ios-btn inline-flex items-center gap-1 px-3 min-h-[40px] text-xs font-semibold ${subBtnCls}`}
                          >
                            {copiedGem === gem.username ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                {copy.copiedBtn}
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                {copy.copyBtn}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSkip(gem.username)}
                            className={`ios-btn px-3 min-h-[40px] text-xs font-semibold ${subBtnCls}`}
                          >
                            {copy.hideBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleLock(gem.username)}
                            className={`ios-btn inline-flex items-center gap-1 px-3 min-h-[40px] text-xs font-semibold ${dangerBtnCls}`}
                          >
                            <Ban className="w-3 h-3" />
                            {copy.lockTgBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerTelegramHaptic('light');
                              setDetailLot({
                                kind: 'gem',
                                username: gem.username,
                                ton: gem.estimateTon,
                                isWord: gem.isWord,
                                status: gem.status,
                                note: gem.note,
                                tracker: matchedTracker || null,
                              });
                            }}
                            className="ml-auto inline-flex items-center gap-0.5 text-xs font-semibold px-2 min-h-[40px]"
                            style={{ color: tgAccent }}
                          >
                            {copy.detailsBtn}
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* Tab 3: Fragment Price & Bid Tracker */}
          {currentTab === 'bids' && (
            <motion.div
              key="tab-bids"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: IOS_EASE }}
              className="space-y-3.5"
            >
              <section className={`p-4 space-y-2 ${cardCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="ios-title text-base font-bold flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-emerald-500" />
                    {copy.bidsHeroTitle}
                  </h2>
                  <button
                    type="button"
                    disabled={busy || (state.watchlist || []).length === 0}
                    onClick={() => void handleCheckWatchAll()}
                    className={`ios-pill ios-btn inline-flex items-center gap-1 px-3 min-h-[34px] text-[11px] font-semibold disabled:opacity-50 ${subBtnCls}`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    {copy.sniperCheckBtn}
                  </button>
                </div>
                <p className={`text-xs ${mutedCls}`}>{copy.bidsHeroSub}</p>
              </section>

              {bidAlerts.length > 0 && (
                <section className={`p-4 space-y-2.5 ${cardCls}`}>
                  <h3 className="ios-title text-sm font-bold">
                    {copy.bidsAlertsTitle} ({bidAlerts.length})
                  </h3>
                  <div className="space-y-2">
                    {bidAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`p-3 rounded-[16px] border flex items-center justify-between gap-3 ${
                          isDark
                            ? 'bg-emerald-500/12 border-emerald-400/30'
                            : 'bg-emerald-50/80 border-emerald-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm">
                              @{alert.username}
                            </span>
                            <span className="ios-pill px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500 text-white">
                              -{alert.dropPercent}%
                            </span>
                          </div>
                          <p className={`text-xs mt-0.5 font-mono ${mutedCls}`}>
                            {alert.previousPriceTon} TON → {alert.currentPriceTon} TON
                            {alert.similarTo ? ` (${copy.similarLabel}: @${alert.similarTo})` : ''}
                          </p>
                        </div>
                        <a
                          href={`https://fragment.com/username/${alert.username}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`ios-btn shrink-0 inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold ${subBtnCls}`}
                        >
                          {copy.openFragment}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <h3 className={`px-1 text-xs font-semibold ${mutedCls}`}>
                  {copy.bidsTrackedTitle} ({trackerItems.length})
                </h3>
                {trackerItems.length === 0 ? (
                  <div className={`p-8 text-center text-xs ${cardCls} ${mutedCls}`}>
                    {copy.bidsEmpty}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {trackerItems.map((item) => (
                      <button
                        key={item.username}
                        type="button"
                        onClick={() => {
                          triggerTelegramHaptic('light');
                          setDetailLot({ kind: 'tracker', tracker: item });
                        }}
                        className={`ios-press-card w-full text-left p-4 space-y-2.5 ${cardCls}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-base truncate">
                              @{item.username}
                            </span>
                            {item.dropPercent > 0 && (
                              <span className="ios-pill px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400">
                                -{item.dropPercent}%
                              </span>
                            )}
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-sm font-bold tabular-nums">
                              {item.currentPriceTon ?? '—'} TON
                            </div>
                            {item.minPriceTon !== null && (
                              <div className={`text-[10px] ${mutedCls}`}>
                                {copy.minFloorLabel}: {item.minPriceTon} TON
                              </div>
                            )}
                          </div>
                        </div>

                        <FragmentSparkline
                          history={item.history}
                          isDark={isDark}
                          dropPercent={item.dropPercent}
                        />

                        {item.similarHandles.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className={`text-[11px] ${mutedCls}`}>
                              {copy.similarLabel}:
                            </span>
                            {item.similarHandles.map((sim) => (
                              <span
                                key={sim}
                                className={`ios-pill px-2 py-0.5 text-[10px] font-mono ${subBtnCls}`}
                              >
                                @{sim}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {/* Tab 4: Saved */}
          {currentTab === 'saved' && (
            <motion.div
              key="tab-saved"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: IOS_EASE }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <span className={`text-xs font-semibold ${mutedCls}`}>
                  {copy.savedCount}:{' '}
                  <AnimatedCounter value={state.saved.length} />
                </span>
                <a
                  href="/api/export/pack"
                  download="gems-pack.txt"
                  className={`ios-pill ios-btn inline-flex items-center gap-1.5 px-3.5 min-h-[36px] text-xs font-semibold ${cardCls}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  {copy.exportPack}
                </a>
              </div>

              <section
                className={`divide-y ${
                  isDark ? 'divide-white/10' : 'divide-black/8'
                } ${cardCls}`}
              >
                {state.saved.length === 0 ? (
                  <div className={`p-8 text-center text-xs ${mutedCls}`}>
                    {copy.noSavedEmpty}
                  </div>
                ) : (
                  state.saved.map((item) => (
                    <div
                      key={item.username}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="truncate">@{item.username}</span>
                        </div>
                        <div
                          className={`text-xs mt-0.5 font-mono tabular-nums ${mutedCls}`}
                        >
                          {item.estimateTon ? `≈ ${item.estimateTon} TON` : copy.tabs.saved}
                        </div>
                      </div>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className={`ios-btn inline-flex items-center gap-1 px-3.5 min-h-[38px] text-xs font-semibold whitespace-nowrap ${subBtnCls}`}
                      >
                        {copy.openLink}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))
                )}
              </section>
            </motion.div>
          )}

          {/* Tab 5: Admin */}
          {currentTab === 'admin' && isAdmin && (
            <motion.div
              key="tab-admin"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: IOS_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-3.5"
            >
              <div className="lg:col-span-6 space-y-3.5">
                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <h2 className="ios-title text-base font-bold">
                    {copy.adminGrantTitle}
                  </h2>
                  <form onSubmit={handleAdminGrant} className="space-y-2.5">
                    <label htmlFor="miniapp-admin-target" className="sr-only">
                      {copy.adminTargetPh}
                    </label>
                    <input
                      id="miniapp-admin-target"
                      type="text"
                      value={adminTarget}
                      onChange={(e) => setAdminTarget(e.target.value)}
                      placeholder={copy.adminTargetPh}
                      className={`ios-btn w-full text-sm px-3.5 min-h-[44px] border ${inputCls}`}
                    />
                    <div className="flex items-center gap-2">
                      <input
                        id="miniapp-admin-days"
                        type="number"
                        min="1"
                        value={adminDays}
                        onChange={(e) => setAdminDays(e.target.value)}
                        placeholder={copy.adminDaysPh}
                        className={`ios-btn w-24 shrink-0 text-sm font-mono tabular-nums px-3 min-h-[42px] border ${inputCls}`}
                      />
                      <input
                        id="miniapp-admin-plan"
                        type="text"
                        value={adminPlanName}
                        onChange={(e) => setAdminPlanName(e.target.value)}
                        placeholder={copy.adminPlanPh}
                        className={`ios-btn flex-1 min-w-0 text-sm px-3.5 min-h-[42px] border ${inputCls}`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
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
                            setAdminDays(p.d);
                            setAdminPlanName(p.name);
                          }}
                          className={`ios-pill ios-btn px-3 py-1.5 text-xs font-semibold ${subBtnCls}`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className={`ios-btn w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 text-sm font-semibold disabled:opacity-50 ${primaryBtnCls}`}
                    >
                      <Gift className="w-4 h-4" />
                      {copy.grantBtn}
                    </button>
                  </form>
                </section>

                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <h2 className="ios-title text-base font-bold flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4" style={{ color: tgAccent }} />
                    {copy.broadcastTitle}
                  </h2>
                  <form onSubmit={handleAdminBroadcast} className="space-y-2.5">
                    <textarea
                      id="miniapp-admin-broadcast"
                      rows={2}
                      value={adminBroadcastText}
                      onChange={(e) => setAdminBroadcastText(e.target.value)}
                      placeholder={copy.broadcastPh}
                      className={`ios-btn w-full text-xs p-3 border ${inputCls}`}
                    />
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Broadcast audience"
                        value={adminBroadcastAud}
                        onChange={(e) =>
                          setAdminBroadcastAud(e.target.value as BroadcastAudience)
                        }
                        className={`ios-btn flex-1 min-w-0 text-xs px-3 min-h-[42px] border ${inputCls}`}
                      >
                        <option value="all">{copy.audAll}</option>
                        <option value="subscribed">{copy.audSub}</option>
                        <option value="unsubscribed">{copy.audUnsub}</option>
                      </select>
                      <button
                        type="submit"
                        disabled={busy || !adminBroadcastText.trim()}
                        className={`ios-btn inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {copy.sendBtn}
                      </button>
                    </div>
                  </form>
                </section>
              </div>

              <div className="lg:col-span-6 space-y-3.5">
                <section className={`p-4 space-y-3 ${cardCls}`}>
                  <h2 className="ios-title text-base font-bold">
                    {copy.genKeyTitle}
                  </h2>
                  <form onSubmit={handleAdminGenKey} className="flex items-center gap-2">
                    <input
                      id="miniapp-admin-key-days"
                      type="number"
                      min="1"
                      value={adminKeyDays}
                      onChange={(e) => setAdminKeyDays(e.target.value)}
                      className={`ios-btn w-20 text-sm font-mono tabular-nums px-3 min-h-[42px] border ${inputCls}`}
                    />
                    <input
                      id="miniapp-admin-key-uses"
                      type="number"
                      min="1"
                      value={adminKeyUses}
                      onChange={(e) => setAdminKeyUses(e.target.value)}
                      className={`ios-btn w-16 text-sm font-mono tabular-nums px-3 min-h-[42px] border ${inputCls}`}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className={`ios-btn flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 text-xs font-semibold disabled:opacity-50 whitespace-nowrap ${primaryBtnCls}`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {copy.genKeyBtn}
                    </button>
                  </form>

                  {generatedKey && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 ${subBtnCls}`}
                    >
                      <span className="font-mono text-xs font-bold truncate">
                        {generatedKey}
                      </span>
                      <button
                        type="button"
                        aria-label="Copy key"
                        onClick={() => {
                          triggerTelegramHaptic('light');
                          void navigator.clipboard?.writeText(generatedKey);
                          setCopiedGenerated(true);
                          window.setTimeout(() => setCopiedGenerated(false), 1500);
                        }}
                        className="p-1 shrink-0"
                      >
                        {copiedGenerated ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </section>

                {state.adminUsers && state.adminUsers.length > 0 && (
                  <section
                    className={`divide-y ${
                      isDark ? 'divide-white/10' : 'divide-black/8'
                    } ${cardCls}`}
                  >
                    <div className="px-4 py-3 text-xs font-bold">
                      {copy.usersTitle} ({state.adminUsers.length})
                    </div>
                    {state.adminUsers.map((u) => (
                      <div key={u.telegramId} className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate">
                            @{u.username}
                          </span>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap ${
                              u.activeSubscription ? 'text-emerald-500' : mutedCls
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
                                void handleAdminQuickGrant(
                                  u.telegramId,
                                  7,
                                  'Подписка · 1 неделя',
                                )
                              }
                              className={`ios-btn px-2.5 min-h-[34px] text-xs font-semibold ${subBtnCls}`}
                            >
                              +7 {copy.daysUnit}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleAdminQuickGrant(
                                  u.telegramId,
                                  30,
                                  'Подписка · 1 месяц',
                                )
                              }
                              className={`ios-btn px-2.5 min-h-[34px] text-xs font-semibold ${subBtnCls}`}
                            >
                              +30 {copy.daysUnit}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleAdminQuickGrant(
                                  u.telegramId,
                                  3650,
                                  'Безлимит (навсегда)',
                                )
                              }
                              className={`ios-btn px-2.5 min-h-[34px] text-xs font-semibold ${positiveBtnCls}`}
                            >
                              {copy.foreverLabel}
                            </button>
                            {u.activeSubscription && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleAdminRevoke(u.telegramId)}
                                className={`ios-btn px-2.5 min-h-[34px] text-xs font-semibold ${dangerBtnCls}`}
                              >
                                {copy.revokeBtn}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </section>
                )}
              </div>
            </motion.div>
          )}


        </AnimatePresence>
      </div>

      {/* Telegram Stories Card Generator Modal */}
      <BottomSheet
        open={storiesCard !== null}
        onClose={() => setStoriesCard(null)}
        title={copy.storiesBtn}
        subtitle="Share rare username card to Telegram Stories"
        isDark={isDark}
      >
        {storiesCard && (
          <div className="space-y-4">
            <div
              className="p-6 rounded-[24px] text-white text-center space-y-4 shadow-2xl relative overflow-hidden"
              style={{
                background: 'linear-gradient(135deg, #0A84FF, #5E5CE6, #BF5AF2)',
              }}
            >
              <div className="absolute inset-0 bg-black/20 backdrop-blur-[2px]" />
              <div className="relative z-10 space-y-2">
                <span className="ios-pill px-3 py-1 text-[10px] font-mono font-bold bg-white/20 text-white uppercase tracking-wider">
                  Gem Hunter · Verified
                </span>
                <div className="font-mono text-2xl font-black tracking-tight">
                  @{storiesCard.username}
                </div>
                <div className="text-sm font-bold text-amber-300">
                  ≈ {storiesCard.ton} TON Valuation
                </div>
                <p className="text-xs text-white/80 max-w-xs mx-auto">
                  {storiesCard.note}
                </p>
              </div>
              <div className="relative z-10 pt-2 border-t border-white/20 text-[11px] font-mono text-white/90">
                Find rare usernames: t.me/Rareusersfindbot
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerTelegramHaptic('success');
                void navigator.clipboard?.writeText(
                  `💎 Rare Gem @${storiesCard.username} (≈ ${storiesCard.ton} TON)! Check via t.me/Rareusersfindbot`,
                );
                setNotice('Card copied for Telegram Stories!');
                setStoriesCard(null);
              }}
              className={`ios-btn w-full min-h-[48px] text-xs font-semibold ${primaryBtnCls}`}
            >
              📋 Copy Story Card & Link
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Floating Glass Tab Bar */}
      <nav
        aria-label="Floating Tab Bar"
        className="fixed bottom-3 inset-x-0 z-40 px-3 pb-safe pointer-events-none"
      >
        <div
          role="tablist"
          className={`pointer-events-auto max-w-md mx-auto h-[58px] p-1 flex items-center gap-1 ${
            isDark ? 'ios-glass-bar-dark' : 'ios-glass-bar-light'
          }`}
        >
          {tabItems.map((tab) => {
            const active = currentTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`miniapp-tab-${tab.id}`}
                onClick={() => {
                  triggerTelegramHaptic('light');
                  setActiveTab(tab.id);
                }}
                className={`relative flex-1 min-w-0 h-full rounded-[999px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active
                    ? isDark
                      ? 'text-white'
                      : 'text-black font-semibold'
                    : isDark
                      ? 'text-white/45 hover:text-white/80'
                      : 'text-black/45 hover:text-black/80'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="floating-tab-pill"
                    transition={IOS_SPRING}
                    className={`absolute inset-0 rounded-[999px] ${
                      isDark
                        ? 'bg-white/[0.18] border border-white/[0.22] shadow-[0_4px_16px_rgba(255,255,255,0.08)]'
                        : 'bg-black/[0.08] border border-black/[0.08] shadow-[0_2px_10px_rgba(0,0,0,0.06)]'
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
              </button>
            );
          })}
        </div>
      </nav>

      {/* Subscription Bottom Sheet */}
      <BottomSheet
        open={paySheetOpen}
        onClose={() => setPaySheetOpen(false)}
        title={copy.sheetPayTitle}
        subtitle={copy.sheetPaySub}
        isDark={isDark}
      >
        {renderSubscriptionCards()}
      </BottomSheet>

      {/* Gem / Fragment Lot Detail Bottom Sheet */}
      <BottomSheet
        open={detailLot !== null}
        onClose={() => setDetailLot(null)}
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
                  <div
                    className={`p-3.5 rounded-[18px] border space-y-2 ${
                      isDark
                        ? 'bg-white/[0.05] border-white/10'
                        : 'bg-black/[0.03] border-black/8'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>
                        {copy.similarLabel}: @{detailLot.tracker.username}
                      </span>
                      <span className="font-mono">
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
                      void handleSave(detailLot.username);
                      setDetailLot(null);
                    }}
                    className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${primaryBtnCls}`}
                  >
                    <Bookmark className="w-4 h-4" />
                    {copy.saveBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyUsername(detailLot.username)}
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
                    className={`ios-btn min-h-[42px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                  >
                    t.me
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={`https://fragment.com/username/${detailLot.username}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`ios-btn min-h-[42px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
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
                      <span className="ios-pill px-2.5 py-0.5 text-xs font-mono font-bold bg-emerald-500 text-white">
                        -{detailLot.tracker.dropPercent}%
                      </span>
                    )}
                    <span className="font-mono text-lg font-bold tabular-nums">
                      {detailLot.tracker.currentPriceTon ?? '—'} TON
                    </span>
                  </div>
                </div>
                <FragmentSparkline
                  history={detailLot.tracker.history}
                  isDark={isDark}
                  dropPercent={detailLot.tracker.dropPercent}
                />
                {detailLot.tracker.similarHandles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-xs ${mutedCls}`}>
                      {copy.similarLabel}:
                    </span>
                    {detailLot.tracker.similarHandles.map((s) => (
                      <span
                        key={s}
                        className={`ios-pill px-2.5 py-1 text-xs font-mono ${subBtnCls}`}
                      >
                        @{s}
                      </span>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleAddWatch(detailLot.tracker.username);
                      setDetailLot(null);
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

      {/* Apple Spotlight Liquid Glass User Reveal Modal */}
      <AppleSpotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        isDark={isDark}
        onSearch={handleSpotlightLookup}
        onSave={handleSave}
        onWatch={handleAddWatch}
        onLock={handleLock}
        onShareStory={(lot) => setStoriesCard(lot)}
        primaryBtnCls={primaryBtnCls}
        subBtnCls={subBtnCls}
        positiveBtnCls={positiveBtnCls}
        dangerBtnCls={dangerBtnCls}
        lang={lang}
        copy={copy}
      />
    </div>
  );
}
