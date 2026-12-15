import { useRef, useState } from 'react';
import {
  Bot,
  Check,
  Cloud,
  Copy,
  Download,
  Globe,
  KeyRound,
  RefreshCw,
  Save,
  Smartphone,
} from 'lucide-react';
import {
  extractApiErrorMessage,
  probeMiniAppUrl,
  updateBotSettings,
  type TelegramStatus,
} from '../api';
import type { BotStoreData } from '../bot/types';
import { useToast } from './ui/ToastProvider';
import { MagneticActionButton, SpotlightSurface } from './ui/motionPrimitives';
import { validateHttpOrEmptyUrl, validateIntRange } from '../utils/reliability';

interface Props {
  store: BotStoreData;
  status: TelegramStatus;
  onStoreUpdate: (next: BotStoreData) => void;
  onStatusUpdate?: (next: BotStatusUpdate) => void;
  onOpenMiniApp?: () => void;
}

type BotStatusUpdate = TelegramStatus;

const GOOGLE_SECRET_GUIDE = `Имя секрета: GEMINI_API_KEY
Где взять бесплатно (без карты): https://aistudio.google.com/apikey -> Create API key
Куда вставить: AI Studio -> Secrets (или Environment Variables на Render/Koyeb) -> Key: GEMINI_API_KEY, Value: AIzaSy...`;

export function TextsAndDeploy({
  store,
  status,
  onStoreUpdate,
  onStatusUpdate,
  onOpenMiniApp,
}: Props) {
  const { showToast } = useToast();
  const [botName, setBotName] = useState(store.settings.botName);
  const [paywallEnabled, setPaywallEnabled] = useState(
    store.settings.paywallEnabled,
  );
  const [freeTrialSearches, setFreeTrialSearches] = useState(
    String(store.settings.freeTrialSearches),
  );
  const [autoTrialHours, setAutoTrialHours] = useState(
    String(store.settings.autoTrialHours ?? 0),
  );
  const [delayMs, setDelayMs] = useState(
    String(store.settings.simulatedSearchDelayMs),
  );
  const [minTon, setMinTon] = useState(String(store.settings.minTon));
  const [wordsOnly, setWordsOnly] = useState(store.settings.wordsOnly);
  const [autoEnabled, setAutoEnabled] = useState(store.settings.autoEnabled);
  const [autoIntervalMinutes, setAutoIntervalMinutes] = useState(
    String(store.settings.autoIntervalMinutes),
  );
  const [aiChatEnabled, setAiChatEnabled] = useState(
    store.settings.aiChatEnabled ?? true,
  );
  const [aiReplyInGroups, setAiReplyInGroups] = useState(
    store.settings.aiReplyInGroups ?? true,
  );
  const [miniAppUrl, setMiniAppUrl] = useState(store.settings.miniAppUrl || '');
  const [texts, setTexts] = useState(store.settings.texts);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedMiniApp, setCopiedMiniApp] = useState(false);
  const [copiedHealth, setCopiedHealth] = useState(false);
  const [copiedSecretName, setCopiedSecretName] = useState(false);
  const [copiedSecretGuide, setCopiedSecretGuide] = useState(false);
  const [probingMiniApp, setProbingMiniApp] = useState(false);
  const [probeNotice, setProbeNotice] = useState<{
    reachable: boolean;
    message: string;
  } | null>(null);
  const saveLockRef = useRef(false);
  const probeLockRef = useRef(false);

  const healthUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/health`
      : '/api/health';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLockRef.current) return;
    setSaveError(null);
    setSavedNotice(null);

    const trimmedBotName = botName.trim();
    if (!trimmedBotName || trimmedBotName.length > 64) {
      const msg = 'Название бота должно быть от 1 до 64 символов.';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const delayCheck = validateIntRange(delayMs, 200, 20000, 'Пауза /find (мс)');
    if (!delayCheck.ok || delayCheck.value === undefined) {
      const msg = delayCheck.error || 'Некорректная пауза';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const minTonCheck = validateIntRange(minTon, 1, 1000000, 'Минимальная оценка TON');
    if (!minTonCheck.ok || minTonCheck.value === undefined) {
      const msg = minTonCheck.error || 'Некорректная оценка TON';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const trialSearchesCheck = validateIntRange(
      freeTrialSearches,
      0,
      1000,
      'Бесплатных поисков',
    );
    if (!trialSearchesCheck.ok || trialSearchesCheck.value === undefined) {
      const msg = trialSearchesCheck.error || 'Некорректное число поисков';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const trialHoursCheck = validateIntRange(
      autoTrialHours,
      0,
      8760,
      'Авто-триал (часов)',
    );
    if (!trialHoursCheck.ok || trialHoursCheck.value === undefined) {
      const msg = trialHoursCheck.error || 'Некорректное число часов триала';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const urlCheck = validateHttpOrEmptyUrl(miniAppUrl);
    if (!urlCheck.ok) {
      const msg = urlCheck.error || 'Некорректный URL Mini App';
      setSaveError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    saveLockRef.current = true;
    setSaving(true);
    try {
      const res = await updateBotSettings({
        botName: trimmedBotName,
        paywallEnabled,
        freeTrialSearches: trialSearchesCheck.value,
        autoTrialHours: trialHoursCheck.value,
        simulatedSearchDelayMs: delayCheck.value,
        minTon: minTonCheck.value,
        wordsOnly,
        autoEnabled,
        autoIntervalMinutes: Number(autoIntervalMinutes) || 10,
        aiChatEnabled,
        aiReplyInGroups,
        miniAppUrl: urlCheck.value ?? '',
        texts,
      });
      onStoreUpdate(res.store);
      setMiniAppUrl(res.store.settings.miniAppUrl || '');
      if (res.status) {
        onStatusUpdate?.(res.status);
      }
      const okMsg = 'Настройки, тексты и кнопка Mini App сохранены.';
      setSavedNotice(okMsg);
      showToast(okMsg, { kind: 'success' });
    } catch (err) {
      const errMsg = extractApiErrorMessage(err, 'Не удалось сохранить настройки');
      setSaveError(errMsg);
      showToast(errMsg, { kind: 'error' });
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  const handleProbeMiniApp = async (explicitCandidate?: string) => {
    if (probeLockRef.current) return;
    setProbeNotice(null);

    const trimmedInput = (explicitCandidate ?? miniAppUrl).trim();
    if (trimmedInput) {
      const urlCheck = validateHttpOrEmptyUrl(trimmedInput);
      if (!urlCheck.ok) {
        const msg = urlCheck.error || 'Некорректный URL Mini App';
        setProbeNotice({ reachable: false, message: msg });
        showToast(msg, { kind: 'error' });
        return;
      }
    }

    let candidateToProbe = trimmedInput;
    if (!candidateToProbe && typeof window !== 'undefined') {
      const origin = window.location.origin;
      if (origin.startsWith('https://') && !origin.includes('://ais-dev-')) {
        candidateToProbe = `${origin}/miniapp`;
      }
    }
    if (!candidateToProbe && status.suggestedMiniAppUrl) {
      candidateToProbe = status.suggestedMiniAppUrl;
    }

    probeLockRef.current = true;
    setProbingMiniApp(true);
    try {
      const res = await probeMiniAppUrl(candidateToProbe || undefined);
      onStoreUpdate(res.store);
      onStatusUpdate?.(res.status);
      if (res.reachable) {
        setMiniAppUrl(res.miniAppUrl);
        const msg = 'Публичный HTTPS подтверждён! Кнопка Mini App в Telegram обновлена.';
        setProbeNotice({ reachable: true, message: msg });
        showToast(msg, { kind: 'success' });
      } else {
        const msg =
          res.reason ||
          'Адрес пока не отвечает публично без входа Google.';
        setProbeNotice({ reachable: false, message: msg });
        showToast(msg, { kind: 'error' });
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Не удалось проверить адрес Mini App');
      setProbeNotice({ reachable: false, message: msg });
      showToast(msg, { kind: 'error' });
    } finally {
      probeLockRef.current = false;
      setProbingMiniApp(false);
    }
  };

  const copyWithFeedback = async (
    value: string,
    onFlag: (val: boolean) => void,
    successText: string,
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      onFlag(true);
      window.setTimeout(() => onFlag(false), 1500);
      showToast(successText, { kind: 'success' });
    } catch {
      showToast('Не удалось скопировать в буфер обмена', { kind: 'error' });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Bot Settings & Bold-Italic Messages */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 mp-panel-card p-5 space-y-5"
      >
        <div>
          <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
            Тексты бота, параметры /find и ИИ-чат
          </h2>
          <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
            Обычные сообщения оформляются карточками Telegram HTML:{' '}
            <code className="font-mono text-[#111113] dark:text-white/80">&lt;b&gt;</code>,{' '}
            <code className="font-mono text-[#111113] dark:text-white/80">&lt;blockquote&gt;</code>,{' '}
            <code className="font-mono text-[#111113] dark:text-white/80">&lt;code&gt;</code>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cfg-bot-name"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Название бота
            </label>
            <input
              id="cfg-bot-name"
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            />
          </div>
          <div>
            <label
              htmlFor="cfg-delay"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Пауза перед ответом /find (мс)
            </label>
            <input
              id="cfg-delay"
              type="number"
              min="200"
              max="20000"
              value={delayMs}
              onChange={(e) => setDelayMs(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="cfg-minton"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Минимальная оценка TON
            </label>
            <input
              id="cfg-minton"
              type="number"
              min="1"
              value={minTon}
              onChange={(e) => setMinTon(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <span className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1.5">
              Авто-триал для новичков (/start)
            </span>
            <div className="grid grid-cols-3 gap-2 mb-2.5">
              {[
                {
                  id: '1search',
                  label: '1 пробный поиск',
                  active: Number(autoTrialHours) === 0 && Number(freeTrialSearches) === 1,
                  onSelect: () => {
                    setAutoTrialHours('0');
                    setFreeTrialSearches('1');
                  },
                },
                {
                  id: '24h',
                  label: '24 часа безлимита',
                  active: Number(autoTrialHours) === 24,
                  onSelect: () => {
                    setAutoTrialHours('24');
                    setFreeTrialSearches('0');
                  },
                },
                {
                  id: 'off',
                  label: 'Выключен',
                  active: Number(autoTrialHours) === 0 && Number(freeTrialSearches) === 0,
                  onSelect: () => {
                    setAutoTrialHours('0');
                    setFreeTrialSearches('0');
                  },
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={opt.onSelect}
                  className={`ios-btn min-h-[44px] py-2 px-2.5 text-xs font-semibold rounded-[12px] transition-colors ${
                    opt.active ? 'mp-btn-primary' : 'mp-btn-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="cfg-trial"
                  className="block text-[11px] font-medium text-[#6E6E73] dark:text-white/55 mb-1"
                >
                  Бесплатных поисков (шт.)
                </label>
                <input
                  id="cfg-trial"
                  type="number"
                  min="0"
                  value={freeTrialSearches}
                  onChange={(e) => setFreeTrialSearches(e.target.value)}
                  className="mp-panel-input w-full min-h-[40px] text-base sm:text-sm px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="cfg-trial-hours"
                  className="block text-[11px] font-medium text-[#6E6E73] dark:text-white/55 mb-1"
                >
                  Либо авто-триал (часов)
                </label>
                <input
                  id="cfg-trial-hours"
                  type="number"
                  min="0"
                  value={autoTrialHours}
                  onChange={(e) => setAutoTrialHours(e.target.value)}
                  className="mp-panel-input w-full min-h-[40px] text-base sm:text-sm px-3 py-1.5 tabular-nums"
                />
              </div>
            </div>
          </div>
          <div>
            <label
              htmlFor="cfg-interval"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Интервал фонового автопоиска
            </label>
            <select
              id="cfg-interval"
              value={autoIntervalMinutes}
              onChange={(e) => setAutoIntervalMinutes(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            >
              <option value="1">Каждую 1 мин.</option>
              <option value="5">Каждые 5 мин.</option>
              <option value="10">Каждые 10 мин.</option>
              <option value="30">Каждые 30 мин.</option>
              <option value="60">Раз в 60 мин.</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="cfg-miniapp-url"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Публичный URL Mini App (необяз.)
            </label>
            <input
              id="cfg-miniapp-url"
              type="url"
              value={miniAppUrl}
              onChange={(e) => setMiniAppUrl(e.target.value)}
              placeholder="https://ваш-домен/miniapp"
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm font-mono px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-[#111113] dark:text-white/90 cursor-pointer">
            <input
              type="checkbox"
              checked={paywallEnabled}
              onChange={(e) => setPaywallEnabled(e.target.checked)}
              className="w-4 h-4 rounded accent-[#536DFF]"
            />
            Платный доступ (требовать подписку)
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-[#111113] dark:text-white/90 cursor-pointer">
            <input
              type="checkbox"
              checked={wordsOnly}
              onChange={(e) => setWordsOnly(e.target.checked)}
              className="w-4 h-4 rounded accent-[#536DFF]"
            />
            Только реальные слова (5–8 букв)
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-[#111113] dark:text-white/90 cursor-pointer">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="w-4 h-4 rounded accent-[#536DFF]"
            />
            Фоновый автопоиск (/auto)
          </label>
        </div>

        {/* AI chat automation card + Google API Secret Helper */}
        <div className="rounded-[18px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.10] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#536DFF]" />
              <span className="text-xs font-bold text-[#111113] dark:text-white">
                ИИ-автоответчик в чате (Gemini Free)
              </span>
            </div>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Без кода и опасных тем
            </span>
          </div>

          <p className="text-xs text-[#6E6E73] dark:text-white/65 leading-relaxed">
            Бот отвечает на обычные вопросы и /ask через бесплатную модель Gemini. Запросы про программирование, скрипты, API и опасные темы автоматически блокируются фильтром.
          </p>

          {/* Ready-to-copy Google API Secret Message */}
          <div className="rounded-[14px] bg-white/80 dark:bg-black/35 border border-black/[0.07] dark:border-white/[0.10] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#111113] dark:text-white/85 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#536DFF]" />
                Настройка секрета Google API
              </span>
              <button
                type="button"
                onClick={() =>
                  void copyWithFeedback(
                    'GEMINI_API_KEY',
                    setCopiedSecretName,
                    'Имя секрета GEMINI_API_KEY скопировано',
                  )
                }
                className="ios-btn mp-btn-secondary inline-flex items-center gap-1 px-3 min-h-[36px] text-[11px] font-mono font-semibold rounded-[10px]"
              >
                {copiedSecretName ? (
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                GEMINI_API_KEY
              </button>
            </div>
            <p className="text-[11px] font-mono leading-relaxed text-[#6E6E73] dark:text-white/65 whitespace-pre-wrap">
              {GOOGLE_SECRET_GUIDE}
            </p>
            <button
              type="button"
              onClick={() =>
                void copyWithFeedback(
                  GOOGLE_SECRET_GUIDE,
                  setCopiedSecretGuide,
                  'Инструкция для секрета скопирована',
                )
              }
              className="ios-btn mp-btn-secondary inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-[11px] font-semibold rounded-[10px]"
            >
              {copiedSecretGuide ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Скопировать инструкцию для секрета
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap gap-5 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111113] dark:text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={aiChatEnabled}
                onChange={(e) => setAiChatEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-[#536DFF]"
              />
              Отвечать на обычные сообщения ИИ
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111113] dark:text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={aiReplyInGroups}
                onChange={(e) => setAiReplyInGroups(e.target.checked)}
                className="w-4 h-4 rounded accent-[#536DFF]"
              />
              Отвечать в группах (при упоминании / «?»)
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-black/[0.07] dark:border-white/[0.09]">
          <div>
            <label
              htmlFor="txt-searching"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Статус при запуске /find (удаляется при находе, заменяется при промахе)
            </label>
            <input
              id="txt-searching"
              type="text"
              value={texts.searching}
              onChange={(e) =>
                setTexts({ ...texts, searching: e.target.value })
              }
              className="mp-panel-input w-full text-sm font-bold italic px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="txt-notfound"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Текст замены, если юзы не найдены
            </label>
            <input
              id="txt-notfound"
              type="text"
              value={texts.notFound}
              onChange={(e) => setTexts({ ...texts, notFound: e.target.value })}
              className="mp-panel-input w-full text-sm font-bold italic px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="txt-welcome"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Приветствие (/start)
            </label>
            <textarea
              id="txt-welcome"
              rows={3}
              value={texts.welcome}
              onChange={(e) => setTexts({ ...texts, welcome: e.target.value })}
              className="mp-panel-input w-full text-sm font-bold italic px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="txt-paywall"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Сообщение оплаты (если нет подписки)
            </label>
            <textarea
              id="txt-paywall"
              rows={2}
              value={texts.paywall}
              onChange={(e) => setTexts({ ...texts, paywall: e.target.value })}
              className="mp-panel-input w-full text-sm font-bold italic px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="min-w-0 flex-1">
            {saveError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {saveError}
              </p>
            )}
            {!saveError && savedNotice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {savedNotice}
              </span>
            )}
          </div>
          <MagneticActionButton
            type="submit"
            disabled={saving}
            className="mp-btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] text-sm font-semibold rounded-[14px] whitespace-nowrap disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Сохраняю…' : 'Сохранить настройки'}
          </MagneticActionButton>
        </div>
      </form>

      {/* Right: Connection Status & Export */}
      <section className="lg:col-span-5 space-y-5">
        <SpotlightSurface className="mp-panel-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
              Подключение к Telegram
            </h2>
            <span
              className={`text-xs font-semibold ${
                status.tokenConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {status.tokenConfigured
                ? status.botUsername
                  ? `Подключён @${status.botUsername}`
                  : 'Токен задан'
                : 'Ожидает токен в Secrets'}
            </span>
          </div>

          <p className="text-xs text-[#6E6E73] dark:text-white/60 leading-relaxed">
            Токен бота хранится безопасно в переменных окружения сервера (раздел{' '}
            <strong className="text-[#111113] dark:text-white">Secrets</strong> в AI
            Studio) и не передаётся в браузер.
          </p>

          <ol className="text-xs text-[#6E6E73] dark:text-white/75 space-y-2 list-decimal list-inside">
            <li>
              Создайте нового бота у{' '}
              <strong className="text-[#111113] dark:text-white">@BotFather</strong>{' '}
              и скопируйте его токен.
            </li>
            <li>
              Добавьте переменную{' '}
              <code className="font-mono bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.5 rounded text-[#111113] dark:text-white">
                TELEGRAM_BOT_TOKEN
              </code>{' '}
              в Secrets, ваш ID в{' '}
              <code className="font-mono bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.5 rounded text-[#111113] dark:text-white">
                TELEGRAM_ADMIN_ID
              </code>{' '}
              и токен Crypto Pay в{' '}
              <code className="font-mono bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.5 rounded text-[#111113] dark:text-white">
                CRYPTOBOT_API_TOKEN
              </code>
              .
            </li>
            <li>
              После перезапуска сервер автоматически запустит бота в режиме{' '}
              <strong className="text-[#111113] dark:text-white">polling</strong>{' '}
              или по webhook.
            </li>
          </ol>

          <div className="pt-3 border-t border-black/[0.07] dark:border-white/[0.09]">
            <div className="text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1.5">
              URL для Webhook (если нужен webhook вместо polling)
            </div>
            <div className="flex items-center gap-2">
              <code className="mp-panel-input flex-1 min-h-[44px] flex items-center text-xs font-mono px-3 py-2 truncate">
                {status.webhookUrl}
              </code>
              <button
                type="button"
                onClick={() =>
                  void copyWithFeedback(
                    status.webhookUrl,
                    setCopiedWebhook,
                    'URL вебхука скопирован',
                  )
                }
                aria-label="Скопировать URL вебхука"
                className="ios-btn mp-btn-secondary w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] shrink-0"
              >
                {copiedWebhook ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {status.lastError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
              Ошибка Telegram API: {status.lastError}
            </p>
          )}
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ios-title text-sm font-bold text-[#111113] dark:text-white">
              Telegram Mini App (/app)
            </h3>
            <span
              className={`text-xs font-semibold ${
                status.miniAppPublic
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {status.miniAppPublic ? 'Публичный HTTPS' : 'Приватный dev-URL'}
            </span>
          </div>
          <p className="text-xs text-[#6E6E73] dark:text-white/60 leading-relaxed">
            {status.miniAppPublic
              ? 'Mini App открывается без входа в Google по кнопке меню и команде /app.'
              : 'Адрес ais-dev закрыт авторизацией Google, поэтому Telegram просит вход. Нажмите «Publish» в AI Studio и проверьте Share-ссылку ниже, или вставьте публичный HTTPS-адрес Render / Koyeb в поле слева.'}
          </p>
          <div className="flex items-center gap-2">
            <code className="mp-panel-input flex-1 min-h-[44px] flex items-center text-xs font-mono px-3 py-2 truncate">
              {status.miniAppUrl}
            </code>
            <button
              type="button"
              onClick={() =>
                void copyWithFeedback(
                  status.miniAppUrl,
                  setCopiedMiniApp,
                  'URL Mini App скопирован',
                )
              }
              aria-label="Скопировать URL Mini App"
              className="ios-btn mp-btn-secondary w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] shrink-0"
            >
              {copiedMiniApp ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          {status.suggestedMiniAppUrl && !status.miniAppPublic && (
            <div className="rounded-[12px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.10] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73] dark:text-white/60">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Globe className="w-3.5 h-3.5 text-[#536DFF]" />
                  Share-адрес после Publish
                </span>
                <button
                  type="button"
                  onClick={() => setMiniAppUrl(status.suggestedMiniAppUrl || '')}
                  className="text-[#536DFF] font-semibold hover:underline whitespace-nowrap shrink-0"
                >
                  Вставить в поле
                </button>
              </div>
              <code className="block text-[11px] font-mono truncate text-[#111113] dark:text-white/85">
                {status.suggestedMiniAppUrl}
              </code>
            </div>
          )}
          {probeNotice && (
            <p
              role={probeNotice.reachable ? 'status' : 'alert'}
              className={`text-xs font-medium leading-relaxed ${
                probeNotice.reachable
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {probeNotice.message}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={probingMiniApp}
              onClick={() => void handleProbeMiniApp()}
              className="ios-btn mp-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold rounded-[14px] whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${probingMiniApp ? 'animate-spin' : ''}`}
              />
              <span>
                {probingMiniApp ? 'Проверяем...' : 'Проверить HTTPS'}
              </span>
            </button>
            {onOpenMiniApp && (
              <MagneticActionButton
                onClick={onOpenMiniApp}
                className="mp-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-[14px] whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Превью Mini App</span>
              </MagneticActionButton>
            )}
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ios-title text-sm font-bold text-[#111113] dark:text-white flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-[#536DFF]" />
              Бесплатный хостинг 24/7 + Фри ИИ (0 ₽)
            </h3>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Без оплаты
            </span>
          </div>
          <ol className="text-xs text-[#6E6E73] dark:text-white/65 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              <strong className="text-[#111113] dark:text-white">Бесплатный ИИ:</strong>{' '}
              возьмите бесплатный ключ{' '}
              <code className="font-mono bg-black/[0.06] dark:bg-white/[0.08] px-1 rounded text-[#111113] dark:text-white">
                GEMINI_API_KEY
              </code>{' '}
              в Google AI Studio — карта не нужна.
            </li>
            <li>
              <strong className="text-[#111113] dark:text-white">
                Бесплатный сервер 24/7:
              </strong>{' '}
              загрузите проект на GitHub и подключите на{' '}
              <strong className="text-[#111113] dark:text-white">Render</strong>,{' '}
              <strong className="text-[#111113] dark:text-white">Koyeb</strong> или{' '}
              <strong className="text-[#111113] dark:text-white">
                Hugging Face Spaces
              </strong>{' '}
              (Node.js, порт <code className="font-mono">3000</code>).
            </li>
            <li>
              <strong className="text-[#111113] dark:text-white">
                Чтобы сервер не засыпал:
              </strong>{' '}
              вставьте адрес <code className="font-mono">/api/health</code> ниже
              в бесплатный монитор{' '}
              <strong className="text-[#111113] dark:text-white">UptimeRobot</strong>.
            </li>
          </ol>
          <div className="flex items-center gap-2">
            <code className="mp-panel-input flex-1 min-h-[44px] flex items-center text-xs font-mono px-3 py-2 truncate">
              {healthUrl}
            </code>
            <button
              type="button"
              onClick={() =>
                void copyWithFeedback(
                  healthUrl,
                  setCopiedHealth,
                  'URL /api/health скопирован',
                )
              }
              aria-label="Скопировать URL проверки здоровья"
              className="ios-btn mp-btn-secondary w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] shrink-0"
            >
              {copiedHealth ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-5 space-y-3">
          <h3 className="ios-title text-sm font-bold text-[#111113] dark:text-white">
            Автономный запуск на своём сервере
          </h3>
          <p className="text-xs text-[#6E6E73] dark:text-white/60 leading-relaxed">
            Скачайте готовый файл <code className="font-mono">packfind-bot.mjs</code>{' '}
            со словарём 5–8 буквенных слов, алгоритмом оценки TON, проверкой
            Fragment/t.me, анимацией /find и оплатой в Telegram Stars.
          </p>
          <a
            href="/api/bot/export"
            download="packfind-bot.mjs"
            className="ios-btn mp-btn-secondary inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-[14px] whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Скачать packfind-bot.mjs
          </a>
        </SpotlightSurface>
      </section>
    </div>
  );
}
