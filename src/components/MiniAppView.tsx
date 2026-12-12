import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Gift,
  KeyRound,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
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
  type MiniAppState,
} from '../api';
import type {
  BroadcastAudience,
  TariffPlan,
  UsernamePattern,
} from '../bot/types';

interface TelegramWebApp {
  initData?: string;
  colorScheme?: 'light' | 'dark';
  ready?: () => void;
  expand?: () => void;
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

type MiniTab = 'search' | 'free' | 'saved' | 'admin';

function rarityPill(ton: number, isDark: boolean) {
  if (ton >= 40) {
    return {
      label: '🔥 ТОП ГЕМ',
      cls: isDark
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (ton >= 15) {
    return {
      label: '✨ РЕДКИЙ',
      cls: isDark
        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
        : 'bg-indigo-50 text-indigo-700 border-indigo-200',
    };
  }
  return {
    label: '💎 ГЕМ',
    cls: isDark
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

function isPalindromeWord(u: string): boolean {
  return u.length === 5 && u[0] === u[4] && u[1] === u[3];
}

export function MiniAppView({ onExitPreview }: { onExitPreview?: () => void }) {
  const tgWebApp =
    typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
  const initData = tgWebApp?.initData || '';
  const isDark = tgWebApp?.colorScheme === 'dark';

  const [previewUserId, setPreviewUserId] = useState<string>('100200301');
  const [state, setState] = useState<MiniAppState | null>(null);
  const [activeTab, setActiveTab] = useState<MiniTab>('search');
  const [checkWord, setCheckWord] = useState('');
  const [keyCode, setKeyCode] = useState('');
  const [prefixInput, setPrefixInput] = useState('');
  const [maskInput, setMaskInput] = useState('');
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

  useEffect(() => {
    tgWebApp?.ready?.();
    tgWebApp?.expand?.();
  }, [tgWebApp]);

  const loadState = async (overrideUserId?: string) => {
    try {
      const next = await fetchMiniAppState(
        initData,
        initData ? undefined : overrideUserId ?? previewUserId,
      );
      setState(next);
      setPrefixInput(next.personalFilter?.prefix || '');
      setMaskInput(next.personalFilter?.mask || '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось загрузить Mini App',
      );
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
        err instanceof Error ? err.message : 'Не удалось обновить фильтр',
      );
    }
  };

  const handleFindPack = async () => {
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
        setNotice(`Найдено свободных юзов: ${res.found.length}`);
        setActiveTab('free');
      } else if (res.warning) {
        setNotice(res.warning);
      } else {
        setNotice(`Проверено ${res.checked} — не найдено в пачке`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка поиска');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOne = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setError(err instanceof Error ? err.message : 'Ошибка проверки');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (username: string) => {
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
          ? `@${username} уже в сохранённых`
          : `@${username} сохранён в подборку`,
      );
      if (checkedCard?.username === username) {
        setCheckedCard(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    }
  };

  const handleSkip = async (username: string) => {
    setError(null);
    try {
      const res = await skipMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка пропуска');
    }
  };

  const handleLock = async (username: string) => {
    setError(null);
    try {
      const res = await lockMiniAppUsername(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
      if (checkedCard?.username === username) {
        setCheckedCard(null);
      }
      setNotice(`@${username} отмечен как ограниченный Telegram и скрыт из выдачи`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка отметки');
    }
  };

  const handlePayStars = async (tariff?: TariffPlan) => {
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
            setNotice('Оплата Stars прошла! Подписка активирована.');
            void loadState();
          }
        });
      } else if (res.previewPaid && res.state) {
        setState(res.state);
        const days = res.tariff?.durationDays || tariff?.durationDays || 30;
        const stars = res.tariff?.starsPrice || tariff?.starsPrice || 150;
        setNotice(
          `Тестовая оплата ${stars} ⭐ выполнена! Подписка активна на ${days} дн.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать счёт');
    } finally {
      setBusy(false);
    }
  };

  const handlePayCrypto = async (plan: TariffPlan) => {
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
      setNotice(
        res.invoice.payUrl
          ? `Счёт @CryptoBot на ${res.invoice.amountUsdt} USDT создан.`
          : `Тестовый счёт @CryptoBot на ${res.invoice.amountUsdt} USDT создан.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка @CryptoBot');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCrypto = async (forceSimulatedPaid = false) => {
    if (!pendingCrypto) return;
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
        setPendingCrypto(null);
        setNotice('Оплата USDT через @CryptoBot подтверждена! Подписка активна.');
      } else {
        setNotice('Оплата пока не поступила. Оплатите счёт и нажмите «Проверить».');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки счёта');
    } finally {
      setBusy(false);
    }
  };

  const handleAddWatch = async (username: string) => {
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
      setNotice(
        res.alreadyExists
          ? `@${username.replace(/^@+/, '').toLowerCase()} уже в снайпере`
          : `🎯 @${username.replace(/^@+/, '').toLowerCase()} добавлен в снайпер`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка добавления в снайпер');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveWatch = async (username: string) => {
    setError(null);
    try {
      const res = await removeMiniAppWatch(
        username,
        initData,
        initData ? undefined : previewUserId,
      );
      setState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  const handleCheckWatchAll = async () => {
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
        `Снайпер проверил ${res.checkedCount} юз., горячих: ${res.alertsCount}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки снайпера');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTarget.trim()) {
      setError('Укажите @username или Telegram ID');
      return;
    }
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
      setError(
        err instanceof Error ? err.message : 'Ошибка выдачи подписки',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAdminGenKey = async (e: React.FormEvent) => {
    e.preventDefault();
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
        `Ключ на ${durationDays >= 3650 ? 'навсегда' : `${durationDays} дн.`} создан`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания ключа');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminBroadcastText.trim()) return;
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
      setError(err instanceof Error ? err.message : 'Ошибка рассылки');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminQuickGrant = async (
    targetId: string,
    days: number,
    planName?: string,
  ) => {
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
      setError(err instanceof Error ? err.message : 'Ошибка продления');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminRevoke = async (targetId: string) => {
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
      setNotice('Подписка пользователя отозвана');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка отзыва подписки');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyCode.trim()) return;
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
        setKeyCode('');
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка активации ключа');
    } finally {
      setBusy(false);
    }
  };

  const surface = isDark
    ? 'bg-slate-950 text-slate-100'
    : 'bg-slate-100/80 text-slate-900';
  const card = isDark
    ? 'bg-slate-900/95 border-slate-800 shadow-sm'
    : 'bg-white border-slate-200/90 shadow-sm';
  const inputCls = isDark
    ? 'border-slate-700 bg-slate-800/80 text-slate-100 placeholder:text-slate-500'
    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const subBtn = isDark
    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
    : 'bg-slate-100 text-slate-700 hover:bg-slate-200';

  if (!state) {
    return (
      <div
        className={`min-h-screen ${surface} flex items-center justify-center p-6`}
      >
        <div className="text-sm font-medium">Загрузка Mini App…</div>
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
    prefix: '',
    mask: '',
    notifyOnFind: true,
  };
  const pf = state.personalFilter || {
    minTon: null,
    wordsOnly: null,
    pattern: 'any' as UsernamePattern,
    prefix: '',
    mask: '',
    notifyOnFind: true,
  };

  return (
    <div className={`min-h-screen ${surface} pb-12 overflow-x-hidden`}>
      <div className="max-w-md mx-auto px-3.5 pt-3.5 space-y-3.5">
        {/* Preview bar when opened outside Telegram */}
        {!state.verifiedTelegram && (
          <div
            className={`border rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs ${card}`}
          >
            {onExitPreview ? (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Панель
              </button>
            ) : (
              <span className={muted}>Превью Mini App</span>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <label htmlFor="miniapp-preview-user" className="sr-only">
                Тестовый пользователь Mini App
              </label>
              <select
                id="miniapp-preview-user"
                value={previewUserId}
                onChange={(e) => setPreviewUserId(e.target.value)}
                className={`text-xs px-2 py-1 rounded-lg border max-w-[190px] ${inputCls}`}
              >
                {state.previewUsers.map((u) => (
                  <option key={u.telegramId} value={u.telegramId}>
                    @{u.username} (
                    {u.role === 'admin'
                      ? 'Админ'
                      : u.activeSubscription
                        ? 'Оплачен'
                        : 'Без подписки'}
                    )
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Hero Header */}
        <header className="rounded-2xl p-4 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white shadow-md border border-white/10">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-blue-200/80 font-semibold">
                5-Letter Gem Hunter
              </div>
              <h1 className="text-base font-bold tracking-tight truncate mt-0.5">
                {state.botName}
              </h1>
              <p className="text-xs text-slate-300 mt-1 truncate">
                @{state.user.username} · порог {eff.minTon} TON · поисков{' '}
                {state.user.totalSearches}
              </p>
            </div>
            <div className="shrink-0">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                  hasAccess
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {state.user.role === 'admin'
                  ? '👑 Админ'
                  : state.user.activeSubscription
                    ? `🟢 ${state.user.remainingDays} дн.`
                    : trialSearchesLeft > 0
                      ? `🎁 Триал: ${trialSearchesLeft}`
                      : '🔒 Без подписки'}
              </span>
            </div>
          </div>
        </header>

        {/* Paywall / Multi-tariff Stars + CryptoBot subscription card when unpaid */}
        {!hasAccess && (
          <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
            <div>
              <h2 className="text-sm font-bold">
                Подписка на поиск и пуши
              </h2>
              <p className={`text-xs mt-0.5 ${muted}`}>
                {trialSearchesLeft > 0
                  ? `У вас есть ${trialSearchesLeft} бесплатный авто-триал поиск ниже! Полный доступ — через Stars или @CryptoBot:`
                  : 'Полный доступ к поиску, маскам, снайперу и экспорту — Stars или @CryptoBot (USDT / TON):'}
              </p>
            </div>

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
                    className={`rounded-xl p-3 border ${
                      isPopular
                        ? isDark
                          ? 'bg-blue-950/60 border-blue-700/60'
                          : 'bg-blue-50/70 border-blue-200'
                        : isDark
                          ? 'bg-slate-800/70 border-slate-700'
                          : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="text-xs font-bold truncate">
                        {plan.name}
                      </div>
                      <span className={`text-[11px] font-mono ${muted}`}>
                        {plan.durationDays} дн.
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePayStars(plan)}
                        className="inline-flex items-center justify-center gap-1 py-2 px-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50 whitespace-nowrap"
                      >
                        <Star className="w-3.5 h-3.5 text-amber-300" />
                        {plan.starsPrice} ⭐ Stars
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePayCrypto(plan)}
                        className="inline-flex items-center justify-center gap-1 py-2 px-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg disabled:opacity-50 whitespace-nowrap"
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
                className={`p-3 rounded-xl border space-y-2 ${
                  isDark
                    ? 'bg-sky-950/50 border-sky-700/60'
                    : 'bg-sky-50 border-sky-200'
                }`}
              >
                <div className="text-xs font-bold">
                  Счёт @CryptoBot · {pendingCrypto.amountUsdt} USDT (
                  {pendingCrypto.planName})
                </div>
                <div className="flex flex-wrap gap-2">
                  {pendingCrypto.payUrl ? (
                    <a
                      href={pendingCrypto.payUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg"
                    >
                      Оплатить в @CryptoBot
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmCrypto(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg disabled:opacity-50"
                    >
                      💎 (Тест) Оплатить {pendingCrypto.amountUsdt} USDT
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmCrypto(false)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${subBtn}`}
                  >
                    🔄 Проверить оплату
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleActivateKey}
              className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2"
            >
              <label htmlFor="miniapp-key" className="sr-only">
                Ключ активации
              </label>
              <input
                id="miniapp-key"
                type="text"
                value={keyCode}
                onChange={(e) => setKeyCode(e.target.value)}
                placeholder="Ключ от владельца (PACK-...)"
                className={`flex-1 min-w-0 text-xs font-mono uppercase px-3 py-2 rounded-lg border ${inputCls}`}
              />
              <button
                type="submit"
                disabled={busy || !keyCode.trim()}
                aria-label="Активировать ключ"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Ок
              </button>
            </form>
          </section>
        )}

        {/* Navigation tabs inside Mini App (compact single-line at 390px) */}
        <div
          role="tablist"
          aria-label="Разделы Mini App"
          className={`grid gap-1 p-1 rounded-xl ${
            isDark ? 'bg-slate-900 border border-slate-800' : 'bg-slate-200/80'
          } ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'search'}
            onClick={() => setActiveTab('search')}
            className={`py-2 px-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
              currentTab === 'search'
                ? isDark
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-white text-slate-900 shadow-sm'
                : isDark
                  ? 'text-slate-400'
                  : 'text-slate-600'
            }`}
          >
            Поиск
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'free'}
            onClick={() => setActiveTab('free')}
            className={`py-2 px-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
              currentTab === 'free'
                ? isDark
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-white text-slate-900 shadow-sm'
                : isDark
                  ? 'text-slate-400'
                  : 'text-slate-600'
            }`}
          >
            Свобод. ({state.freeGems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'saved'}
            onClick={() => setActiveTab('saved')}
            className={`py-2 px-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
              currentTab === 'saved'
                ? isDark
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-white text-slate-900 shadow-sm'
                : isDark
                  ? 'text-slate-400'
                  : 'text-slate-600'
            }`}
          >
            Сохр. ({state.saved.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'admin'}
              onClick={() => setActiveTab('admin')}
              className={`py-2 px-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
                currentTab === 'admin'
                  ? isDark
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : isDark
                    ? 'text-slate-400'
                    : 'text-slate-600'
              }`}
            >
              Админ
            </button>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
        {notice && (
          <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            {notice}
          </p>
        )}

        {/* Tab 1: Search + Personal Filters + Referral */}
        {currentTab === 'search' && (
          <div className="space-y-3.5">
            {/* Search CTA */}
            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Быстрый поиск пачки</h2>
                <span className={`text-[11px] font-mono ${muted}`}>
                  от {eff.minTon} TON
                  {eff.mask
                    ? ` · @${eff.mask}`
                    : eff.prefix
                      ? ` · @${eff.prefix}...`
                      : ''}
                </span>
              </div>
              <p className={`text-xs ${muted}`}>
                Подбирает свободные 5-буквенные юзы по вашему фильтру/маске и
                проверяет Fragment + t.me.
              </p>
              <button
                type="button"
                disabled={busy || !canSearch}
                onClick={() => void handleFindPack()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-slate-900 to-blue-900 hover:from-slate-800 hover:to-blue-800 rounded-xl transition-all disabled:opacity-50 shadow-sm"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                {busy
                  ? 'Проверяю Fragment и t.me…'
                  : !hasAccess && trialSearchesLeft > 0
                    ? `Пробный поиск (осталось ${trialSearchesLeft})`
                    : 'Найти свободные юзы'}
              </button>
            </section>

            {/* Personal Filters */}
            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  Персональные фильтры
                </h2>
                <button
                  type="button"
                  onClick={() => void applyFilterPatch({ reset: true })}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${muted} hover:text-blue-600`}
                >
                  <RotateCcw className="w-3 h-3" />
                  Сброс
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <div className={`text-[11px] font-medium mb-1.5 ${muted}`}>
                    Минимальная оценка TON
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
                          className={`py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : `${subBtn} border-transparent`
                          }`}
                        >
                          {val}+
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className={`text-[11px] font-medium mb-1.5 ${muted}`}>
                    Маска юзернейма
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'any', label: '🌐 Любая маска', span: true },
                        { id: 'palindrome', label: '🔄 Палиндром' },
                        { id: 'cvcvc', label: '🎵 CVCVC' },
                        { id: 'doubles', label: '👯 Двойные (ballo)' },
                        { id: 'rare_free', label: '🔤 Без q/x/z/j/w' },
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
                          className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-left truncate transition-colors ${
                            'span' in opt && opt.span ? 'col-span-2' : ''
                          } ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : `${subBtn} border-transparent`
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      void applyFilterPatch({ wordsOnly: !eff.wordsOnly })
                    }
                    className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                      eff.wordsOnly
                        ? 'bg-emerald-600 text-white'
                        : subBtn
                    }`}
                  >
                    📖 Только слова: {eff.wordsOnly ? 'Вкл' : 'Выкл'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void applyFilterPatch({ notifyOnFind: !pf.notifyOnFind })
                    }
                    className={`inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                      pf.notifyOnFind
                        ? 'bg-indigo-600 text-white'
                        : subBtn
                    }`}
                  >
                    {pf.notifyOnFind ? (
                      <Bell className="w-3.5 h-3.5" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5" />
                    )}
                    Пуши: {pf.notifyOnFind ? 'Вкл' : 'Выкл'}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void applyFilterPatch({ mask: maskInput });
                  }}
                  className="space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <label htmlFor="miniapp-mask" className="sr-only">
                      Умная маска
                    </label>
                    <input
                      id="miniapp-mask"
                      type="text"
                      maxLength={8}
                      value={maskInput}
                      onChange={(e) => setMaskInput(e.target.value)}
                      placeholder="Маска: k*m*t, -io, -ex"
                      className={`flex-1 min-w-0 text-xs font-mono px-3 py-2 rounded-lg border ${inputCls}`}
                    />
                    <button
                      type="submit"
                      className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${subBtn}`}
                    >
                      Маска
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['***io', '***ex', '*oo**'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setMaskInput(preset);
                          void applyFilterPatch({ mask: preset });
                        }}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded-md ${
                          pf.mask === preset
                            ? 'bg-blue-600 text-white'
                            : subBtn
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
                        className="px-2 py-0.5 text-[11px] text-red-600 bg-red-50 rounded-md"
                      >
                        Сброс маски
                      </button>
                    )}
                  </div>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void applyFilterPatch({ prefix: prefixInput });
                  }}
                  className="flex items-center gap-2"
                >
                  <label htmlFor="miniapp-prefix" className="sr-only">
                    Префикс юзернейма
                  </label>
                  <input
                    id="miniapp-prefix"
                    type="text"
                    maxLength={3}
                    value={prefixInput}
                    onChange={(e) => setPrefixInput(e.target.value)}
                    placeholder="Начало (1–3 буквы, напр. be)"
                    className={`flex-1 min-w-0 text-xs font-mono px-3 py-2 rounded-lg border ${inputCls}`}
                  />
                  <button
                    type="submit"
                    className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${subBtn}`}
                  >
                    Префикс
                  </button>
                </form>
              </div>
            </section>

            {/* Single check */}
            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <h2 className="text-sm font-bold">Проверить один юзернейм</h2>
              <form
                onSubmit={handleCheckOne}
                className="flex items-center gap-2"
              >
                <label htmlFor="miniapp-check-word" className="sr-only">
                  5-буквенный юзернейм
                </label>
                <input
                  id="miniapp-check-word"
                  type="text"
                  maxLength={10}
                  value={checkWord}
                  onChange={(e) => setCheckWord(e.target.value)}
                  placeholder="Например: belto"
                  className={`flex-1 min-w-0 text-sm font-mono px-3 py-2 rounded-xl border ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={busy || !canSearch || !checkWord.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 whitespace-nowrap"
                >
                  <Search className="w-4 h-4" />
                  Проверить
                </button>
              </form>

              {checkedCard && (
                <div className="pt-3 border-t border-slate-200/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm">
                      @{checkedCard.username}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      ≈ {checkedCard.ton} TON
                    </span>
                  </div>
                  <p className={`text-xs ${muted}`}>{checkedCard.note}</p>
                  {checkedCard.status === 'free' ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleSave(checkedCard.username)}
                        className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg"
                      >
                        💎 Сохранить
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLock(checkedCard.username)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-red-50 text-red-600 rounded-lg"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Блок в ТГ
                      </button>
                      <a
                        href={`https://t.me/${checkedCard.username}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`min-h-[38px] inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg ${subBtn}`}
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
                        className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        Следить за @{checkedCard.username} (Снайпер)
                      </button>
                    )
                  )}
                </div>
              )}
            </section>

            {/* Sniper Watchlist */}
            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Crosshair className="w-4 h-4 text-blue-600" />
                  Снайпер юзов ({(state.watchlist || []).length})
                </h2>
                <button
                  type="button"
                  disabled={busy || (state.watchlist || []).length === 0}
                  onClick={() => void handleCheckWatchAll()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg disabled:opacity-50 ${subBtn}`}
                >
                  <RefreshCw className="w-3 h-3" />
                  Проверить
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
                  Юзернейм для отслеживания
                </label>
                <input
                  id="miniapp-watch-input"
                  type="text"
                  maxLength={12}
                  value={watchInput}
                  onChange={(e) => setWatchInput(e.target.value)}
                  placeholder="Занятый 5-букв юз (@music)"
                  className={`flex-1 min-w-0 text-xs font-mono px-3 py-2 rounded-lg border ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={busy || !watchInput.trim()}
                  className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  Следить
                </button>
              </form>
              {state.watchlist && state.watchlist.length > 0 && (
                <div className="divide-y divide-slate-200/60">
                  {state.watchlist.map((w) => (
                    <div
                      key={w.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold">
                          @{w.username}
                        </span>{' '}
                        <span className={muted}>
                          {w.lastStatus === 'free'
                            ? '🟢 Свободен!'
                            : w.lastStatus === 'fragment'
                              ? '🟣 Fragment'
                              : w.lastStatus === 'locked'
                                ? '⛔ Блок'
                                : w.lastStatus === 'taken'
                                  ? '🔴 Занят'
                                  : '⏳ Ждёт'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveWatch(w.username)}
                        aria-label={`Удалить @${w.username} из снайпера`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Referral program card */}
            {state.referral && (
              <section className={`border rounded-2xl p-4 space-y-2.5 ${card}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-600" />
                    Рефералка (+{state.referral.bonusDays} дн.)
                  </h2>
                  <span className="text-xs font-mono font-semibold text-emerald-600">
                    {state.referral.count} пригл. · +{state.referral.daysEarned} дн.
                  </span>
                </div>
                <p className={`text-xs ${muted}`}>
                  Отправьте ссылку другу — когда он оплатит подписку, вы
                  автоматически получите +{state.referral.bonusDays} дня бесплатно.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Реферальная ссылка"
                    value={state.referral.link}
                    className={`flex-1 min-w-0 text-xs font-mono px-3 py-2 rounded-lg border ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(state.referral.link);
                      setCopiedRef(true);
                      window.setTimeout(() => setCopiedRef(false), 1500);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${subBtn}`}
                  >
                    {copiedRef ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Скоп.
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Копир.
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* Tab 2: Free Gems */}
        {currentTab === 'free' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className={`text-xs font-medium ${muted}`}>
                Найдено: {state.freeGems.length}
              </span>
              <a
                href="/api/export/pack"
                download="gems-pack.txt"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${card}`}
              >
                <Download className="w-3.5 h-3.5" />
                Экспорт пачки (.txt)
              </a>
            </div>
            <section
              className={`border rounded-2xl divide-y ${
                isDark ? 'divide-slate-800' : 'divide-slate-200/70'
              } ${card}`}
            >
              {state.freeGems.length === 0 ? (
                <div className={`p-8 text-center text-xs ${muted}`}>
                  Свободных юзов пока нет. Нажмите «Найти свободные юзы».
                </div>
              ) : (
              state.freeGems.map((gem) => {
                const badge = rarityPill(gem.estimateTon, isDark);
                return (
                  <div key={gem.username} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-sm truncate">
                          @{gem.username}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                        ≈ {gem.estimateTon} TON
                      </span>
                    </div>
                    <p className={`text-xs ${muted}`}>
                      {gem.isWord ? '📖 Реальное слово' : '🧬 Брендовый юз'}
                      {isPalindromeWord(gem.username) ? ' · 🔄 палиндром' : ''}
                      {' · '}
                      {gem.note}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handleSave(gem.username)}
                        className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold bg-slate-900 text-white rounded-lg"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        Сохранить
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSkip(gem.username)}
                        className={`px-2.5 min-h-[36px] text-xs font-medium rounded-lg ${subBtn}`}
                      >
                        Пропустить
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLock(gem.username)}
                        title="Отметить как недоступный/ограниченный в Telegram"
                        className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium bg-red-50 text-red-600 rounded-lg"
                      >
                        <Ban className="w-3 h-3" />
                        Блок ТГ
                      </button>
                      <a
                        href={`https://t.me/${gem.username}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-blue-600 min-h-[36px] px-1"
                      >
                        t.me
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })
              )}
            </section>
          </div>
        )}

        {/* Tab 3: Saved */}
        {currentTab === 'saved' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className={`text-xs font-medium ${muted}`}>
                Сохранённых: {state.saved.length}
              </span>
              <a
                href="/api/export/pack"
                download="gems-pack.txt"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${card}`}
              >
                <Download className="w-3.5 h-3.5" />
                Экспорт (.txt)
              </a>
            </div>
            <section
              className={`border rounded-2xl divide-y ${
                isDark ? 'divide-slate-800' : 'divide-slate-200/70'
              } ${card}`}
            >
              {state.saved.length === 0 ? (
                <div className={`p-8 text-center text-xs ${muted}`}>
                  Сохранённых юзов пока нет.
                </div>
              ) : (
                state.saved.map((item) => (
                  <div
                    key={item.username}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>@{item.username}</span>
                      </div>
                      <div
                        className={`text-xs mt-0.5 font-mono tabular-nums ${muted}`}
                      >
                        {item.estimateTon ? `≈ ${item.estimateTon} TON` : 'Сохранён'}
                      </div>
                    </div>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg whitespace-nowrap"
                    >
                      Открыть
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {/* Tab 4: Admin */}
        {currentTab === 'admin' && isAdmin && (
          <div className="space-y-3.5">
            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <h2 className="text-sm font-bold">Выдать любую подписку</h2>
              <form onSubmit={handleAdminGrant} className="space-y-2.5">
                <div>
                  <label htmlFor="miniapp-admin-target" className="sr-only">
                    @username или Telegram ID
                  </label>
                  <input
                    id="miniapp-admin-target"
                    type="text"
                    value={adminTarget}
                    onChange={(e) => setAdminTarget(e.target.value)}
                    placeholder="@username или Telegram ID"
                    className={`w-full text-sm px-3 py-2 rounded-xl border ${inputCls}`}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-24 shrink-0">
                    <label htmlFor="miniapp-admin-days" className="sr-only">
                      Дней
                    </label>
                    <input
                      id="miniapp-admin-days"
                      type="number"
                      min="1"
                      value={adminDays}
                      onChange={(e) => setAdminDays(e.target.value)}
                      placeholder="Дней"
                      className={`w-full text-sm font-mono tabular-nums px-3 py-2 rounded-xl border ${inputCls}`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label htmlFor="miniapp-admin-plan" className="sr-only">
                      Название подписки
                    </label>
                    <input
                      id="miniapp-admin-plan"
                      type="text"
                      value={adminPlanName}
                      onChange={(e) => setAdminPlanName(e.target.value)}
                      placeholder="Название (напр. VIP)"
                      className={`w-full text-sm px-3 py-2 rounded-xl border ${inputCls}`}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '1 дн.', d: '1', name: 'Тест · 1 день' },
                    { label: '7 дн.', d: '7', name: 'Подписка · 1 неделя' },
                    { label: '30 дн.', d: '30', name: 'Подписка · 1 месяц' },
                    {
                      label: 'Навсегда',
                      d: '3650',
                      name: 'Безлимит (навсегда)',
                    },
                  ].map((p) => (
                    <button
                      key={p.d}
                      type="button"
                      onClick={() => {
                        setAdminDays(p.d);
                        setAdminPlanName(p.name);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg ${subBtn}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-xl disabled:opacity-50"
                >
                  <Gift className="w-4 h-4" />
                  Выдать подписку
                </button>
              </form>
            </section>

            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-blue-600" />
                Рассылка новостей
              </h2>
              <form onSubmit={handleAdminBroadcast} className="space-y-2.5">
                <label htmlFor="miniapp-admin-broadcast" className="sr-only">
                  Текст рассылки
                </label>
                <textarea
                  id="miniapp-admin-broadcast"
                  rows={2}
                  value={adminBroadcastText}
                  onChange={(e) => setAdminBroadcastText(e.target.value)}
                  placeholder="Текст новости для пользователей…"
                  className={`w-full text-xs px-3 py-2 rounded-xl border ${inputCls}`}
                />
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Аудитория рассылки"
                    value={adminBroadcastAud}
                    onChange={(e) =>
                      setAdminBroadcastAud(e.target.value as BroadcastAudience)
                    }
                    className={`flex-1 min-w-0 text-xs px-2.5 py-2 rounded-xl border ${inputCls}`}
                  >
                    <option value="all">Вся база</option>
                    <option value="subscribed">С подпиской</option>
                    <option value="unsubscribed">Без подписки</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busy || !adminBroadcastText.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Отправить
                  </button>
                </div>
              </form>
            </section>

            <section className={`border rounded-2xl p-4 space-y-3 ${card}`}>
              <h2 className="text-sm font-bold">Создать ключ на любой срок</h2>
              <form
                onSubmit={handleAdminGenKey}
                className="flex items-center gap-2"
              >
                <label htmlFor="miniapp-admin-key-days" className="sr-only">
                  Срок ключа в днях
                </label>
                <input
                  id="miniapp-admin-key-days"
                  type="number"
                  min="1"
                  value={adminKeyDays}
                  onChange={(e) => setAdminKeyDays(e.target.value)}
                  className={`w-20 text-sm font-mono tabular-nums px-3 py-2 rounded-xl border ${inputCls}`}
                  title="Срок в днях"
                />
                <label htmlFor="miniapp-admin-key-uses" className="sr-only">
                  Количество активаций
                </label>
                <input
                  id="miniapp-admin-key-uses"
                  type="number"
                  min="1"
                  value={adminKeyUses}
                  onChange={(e) => setAdminKeyUses(e.target.value)}
                  className={`w-16 text-sm font-mono tabular-nums px-3 py-2 rounded-xl border ${inputCls}`}
                  title="Активаций"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-blue-700 rounded-xl disabled:opacity-50 whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Создать ключ
                </button>
              </form>

              {generatedKey && (
                <div className="flex items-center justify-between gap-2 bg-slate-100 rounded-xl px-3 py-2">
                  <span className="font-mono text-xs font-bold text-slate-900 truncate">
                    {generatedKey}
                  </span>
                  <button
                    type="button"
                    aria-label="Скопировать созданный ключ"
                    onClick={() => {
                      void navigator.clipboard?.writeText(generatedKey);
                      setCopiedGenerated(true);
                      window.setTimeout(() => setCopiedGenerated(false), 1500);
                    }}
                    className="p-1 text-slate-600 hover:text-slate-900 shrink-0"
                  >
                    {copiedGenerated ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </section>

            {state.adminUsers && state.adminUsers.length > 0 && (
              <section
                className={`border rounded-2xl divide-y ${
                  isDark ? 'divide-slate-800' : 'divide-slate-200/70'
                } ${card}`}
              >
                <div className="px-4 py-3 text-xs font-bold">
                  Пользователи ({state.adminUsers.length})
                </div>
                {state.adminUsers.map((u) => (
                  <div key={u.telegramId} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">
                        @{u.username}
                      </span>
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          u.activeSubscription ? 'text-emerald-600' : muted
                        }`}
                      >
                        {u.role === 'admin'
                          ? 'Админ'
                          : u.activeSubscription
                            ? `${u.remainingDays} дн.`
                            : 'Нет подписки'}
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
                          className="px-2.5 min-h-[34px] text-xs font-medium bg-blue-50 text-blue-700 rounded-lg"
                        >
                          +7 дн.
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
                          className="px-2.5 min-h-[34px] text-xs font-medium bg-blue-50 text-blue-700 rounded-lg"
                        >
                          +30 дн.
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
                          className="px-2.5 min-h-[34px] text-xs font-medium bg-emerald-50 text-emerald-700 rounded-lg"
                        >
                          Навсегда
                        </button>
                        {u.activeSubscription && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAdminRevoke(u.telegramId)}
                            className="px-2.5 min-h-[34px] text-xs font-medium bg-red-50 text-red-600 rounded-lg"
                          >
                            Сбросить
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
