import { useState } from 'react';
import {
  Bot,
  Check,
  Cloud,
  Copy,
  Download,
  KeyRound,
  Save,
  Smartphone,
} from 'lucide-react';
import { updateBotSettings, type TelegramStatus } from '../api';
import type { BotStoreData } from '../bot/types';
import { MagneticActionButton, SpotlightSurface } from './ui/motionPrimitives';

interface Props {
  store: BotStoreData;
  status: TelegramStatus;
  onStoreUpdate: (next: BotStoreData) => void;
  onStatusUpdate?: (next: TelegramStatus) => void;
  onOpenMiniApp?: () => void;
}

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
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedMiniApp, setCopiedMiniApp] = useState(false);
  const [copiedHealth, setCopiedHealth] = useState(false);
  const [copiedSecretName, setCopiedSecretName] = useState(false);
  const [copiedSecretGuide, setCopiedSecretGuide] = useState(false);

  const healthUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/health`
      : '/api/health';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      const res = await updateBotSettings({
        botName: botName.trim() || store.settings.botName,
        paywallEnabled,
        freeTrialSearches: Math.max(0, Number(freeTrialSearches) || 0),
        autoTrialHours: Math.max(0, Number(autoTrialHours) || 0),
        simulatedSearchDelayMs: Math.min(
          20000,
          Math.max(200, Number(delayMs) || 1200),
        ),
        minTon: Math.max(1, Number(minTon) || 10),
        wordsOnly,
        autoEnabled,
        autoIntervalMinutes: Number(autoIntervalMinutes) || 10,
        aiChatEnabled,
        aiReplyInGroups,
        miniAppUrl: miniAppUrl.trim(),
        texts,
      });
      onStoreUpdate(res.store);
      if (res.status) {
        onStatusUpdate?.(res.status);
      }
      setSavedNotice('Настройки и тексты бота сохранены.');
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(status.webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const copyMiniApp = async () => {
    try {
      await navigator.clipboard.writeText(status.miniAppUrl);
      setCopiedMiniApp(true);
      window.setTimeout(() => setCopiedMiniApp(false), 1500);
    } catch {
      // Clipboard fallback ignored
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
                  className={`ios-btn py-2 px-2.5 text-xs font-semibold rounded-[12px] transition-colors ${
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
                onClick={() => {
                  void navigator.clipboard?.writeText('GEMINI_API_KEY');
                  setCopiedSecretName(true);
                  window.setTimeout(() => setCopiedSecretName(false), 1500);
                }}
                className="ios-btn mp-btn-secondary inline-flex items-center gap-1 px-2.5 min-h-[28px] text-[11px] font-mono font-semibold rounded-[9px]"
              >
                {copiedSecretName ? (
                  <Check className="w-3 h-3 text-emerald-500" />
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
              onClick={() => {
                void navigator.clipboard?.writeText(GOOGLE_SECRET_GUIDE);
                setCopiedSecretGuide(true);
                window.setTimeout(() => setCopiedSecretGuide(false), 1500);
              }}
              className="ios-btn mp-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[32px] text-[11px] font-semibold rounded-[10px]"
            >
              {copiedSecretGuide ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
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

        <div className="flex items-center justify-between gap-3 pt-2">
          <div>
            {savedNotice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {savedNotice}
              </span>
            )}
          </div>
          <MagneticActionButton
            type="submit"
            disabled={saving}
            className="mp-btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] text-sm font-semibold rounded-[14px] whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            Сохранить настройки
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
                  : 'text-amber-600 dark:text-amber-300'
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
              <code className="mp-panel-input flex-1 text-xs font-mono px-3 py-2 truncate">
                {status.webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => void copyWebhook()}
                aria-label="Скопировать URL вебхука"
                className="ios-btn mp-btn-secondary p-2.5 rounded-[12px]"
              >
                {copiedWebhook ? (
                  <Check className="w-4 h-4 text-emerald-500" />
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
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {status.miniAppPublic ? 'Публичный HTTPS' : 'Приватный dev-URL'}
            </span>
          </div>
          <p className="text-xs text-[#6E6E73] dark:text-white/60 leading-relaxed">
            {status.miniAppPublic
              ? 'Mini App открывается без входа в Google по кнопке меню и команде /app.'
              : 'Адрес ais-dev закрыт авторизацией Google, поэтому внутри Telegram просит вход. Можно без ПК загрузить код на Render / Koyeb (free tier) или опубликовать приложение (Publish) и вставить публичный HTTPS-адрес слева.'}
          </p>
          <div className="flex items-center gap-2">
            <code className="mp-panel-input flex-1 text-xs font-mono px-3 py-2 truncate">
              {status.miniAppUrl}
            </code>
            <button
              type="button"
              onClick={() => void copyMiniApp()}
              aria-label="Скопировать URL Mini App"
              className="ios-btn mp-btn-secondary p-2.5 rounded-[12px]"
            >
              {copiedMiniApp ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          {onOpenMiniApp && (
            <MagneticActionButton
              onClick={onOpenMiniApp}
              className="mp-btn-primary inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-[14px] whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              Открыть превью Mini App
            </MagneticActionButton>
          )}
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
            <code className="mp-panel-input flex-1 text-xs font-mono px-3 py-2 truncate">
              {healthUrl}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(healthUrl);
                setCopiedHealth(true);
                window.setTimeout(() => setCopiedHealth(false), 1500);
              }}
              aria-label="Скопировать URL проверки здоровья"
              className="ios-btn mp-btn-secondary p-2.5 rounded-[12px]"
            >
              {copiedHealth ? (
                <Check className="w-4 h-4 text-emerald-500" />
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
            className="ios-btn mp-btn-secondary inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 min-h-[42px] text-sm font-semibold rounded-[14px] whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Скачать packfind-bot.mjs
          </a>
        </SpotlightSurface>
      </section>
    </div>
  );
}
