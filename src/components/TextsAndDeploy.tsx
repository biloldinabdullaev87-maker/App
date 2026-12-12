import { useState } from 'react';
import { Bot, Check, Cloud, Copy, Download, Save, Smartphone } from 'lucide-react';
import { updateBotSettings, type TelegramStatus } from '../api';
import type { BotStoreData } from '../bot/types';

interface Props {
  store: BotStoreData;
  status: TelegramStatus;
  onStoreUpdate: (next: BotStoreData) => void;
  onStatusUpdate?: (next: TelegramStatus) => void;
  onOpenMiniApp?: () => void;
}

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
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Тексты бота, параметры /find и ИИ-чат
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Обычные сообщения оформляются карточками Telegram HTML:{' '}
            <code className="font-mono text-slate-700">&lt;b&gt;</code>,{' '}
            <code className="font-mono text-slate-700">&lt;blockquote&gt;</code>,{' '}
            <code className="font-mono text-slate-700">&lt;code&gt;</code>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cfg-bot-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Название бота
            </label>
            <input
              id="cfg-bot-name"
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label
              htmlFor="cfg-delay"
              className="block text-xs font-medium text-slate-700 mb-1"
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
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="cfg-minton"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Минимальная оценка TON
            </label>
            <input
              id="cfg-minton"
              type="number"
              min="1"
              value={minTon}
              onChange={(e) => setMinTon(e.target.value)}
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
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
                  className={`py-2 px-2.5 text-xs font-medium rounded-lg border transition-colors ${
                    opt.active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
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
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Бесплатных поисков (шт.)
                </label>
                <input
                  id="cfg-trial"
                  type="number"
                  min="0"
                  value={freeTrialSearches}
                  onChange={(e) => setFreeTrialSearches(e.target.value)}
                  className="w-full min-h-[40px] text-base sm:text-sm px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="cfg-trial-hours"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Либо авто-триал (часов)
                </label>
                <input
                  id="cfg-trial-hours"
                  type="number"
                  min="0"
                  value={autoTrialHours}
                  onChange={(e) => setAutoTrialHours(e.target.value)}
                  className="w-full min-h-[40px] text-base sm:text-sm px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            </div>
          </div>
          <div>
            <label
              htmlFor="cfg-interval"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Интервал фонового автопоиска
            </label>
            <select
              id="cfg-interval"
              value={autoIntervalMinutes}
              onChange={(e) => setAutoIntervalMinutes(e.target.value)}
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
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
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Публичный URL Mini App (необяз.)
            </label>
            <input
              id="cfg-miniapp-url"
              type="url"
              value={miniAppUrl}
              onChange={(e) => setMiniAppUrl(e.target.value)}
              placeholder="https://ваш-домен/miniapp"
              className="w-full min-h-[42px] text-base sm:text-sm font-mono px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={paywallEnabled}
              onChange={(e) => setPaywallEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700"
            />
            Платный доступ (требовать подписку)
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={wordsOnly}
              onChange={(e) => setWordsOnly(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700"
            />
            Только реальные слова (5–8 букв)
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700"
            />
            Фоновый автопоиск (/auto)
          </label>
        </div>

        {/* AI chat automation card */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-blue-700" />
              <span className="text-xs font-bold text-slate-900">
                ИИ-автоответчик в чате (Gemini Free)
              </span>
            </div>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Без кода и опасных тем
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Бот отвечает на обычные вопросы и /ask через бесплатную модель
            Gemini (нужен бесплатный{' '}
            <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">
              GEMINI_API_KEY
            </code>{' '}
            в Secrets). Запросы про программирование, скрипты, API и
            опасные/незаконные темы автоматически блокируются фильтром.
          </p>
          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={aiChatEnabled}
                onChange={(e) => setAiChatEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Отвечать на обычные сообщения ИИ
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={aiReplyInGroups}
                onChange={(e) => setAiReplyInGroups(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Отвечать в группах (при упоминании / «?»)
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-200">
          <div>
            <label
              htmlFor="txt-searching"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Статус при запуске /find (удаляется при находе, заменяется при
              промахе)
            </label>
            <input
              id="txt-searching"
              type="text"
              value={texts.searching}
              onChange={(e) =>
                setTexts({ ...texts, searching: e.target.value })
              }
              className="w-full text-sm font-bold italic px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="txt-notfound"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Текст замены, если юзы не найдены
            </label>
            <input
              id="txt-notfound"
              type="text"
              value={texts.notFound}
              onChange={(e) => setTexts({ ...texts, notFound: e.target.value })}
              className="w-full text-sm font-bold italic px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="txt-welcome"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Приветствие (/start)
            </label>
            <textarea
              id="txt-welcome"
              rows={3}
              value={texts.welcome}
              onChange={(e) => setTexts({ ...texts, welcome: e.target.value })}
              className="w-full text-sm font-bold italic px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="txt-paywall"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Сообщение оплаты (если нет подписки)
            </label>
            <textarea
              id="txt-paywall"
              rows={2}
              value={texts.paywall}
              onChange={(e) => setTexts({ ...texts, paywall: e.target.value })}
              className="w-full text-sm font-bold italic px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <div>
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-700">
                {savedNotice}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            Сохранить настройки
          </button>
        </div>
      </form>

      {/* Right: Connection Status & Export */}
      <section className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Подключение к Telegram
            </h2>
            <span
              className={`text-xs font-medium ${
                status.tokenConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {status.tokenConfigured
                ? status.botUsername
                  ? `Подключён @${status.botUsername}`
                  : 'Токен задан'
                : 'Ожидает токен в Secrets'}
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Токен бота хранится безопасно в переменных окружения сервера
            (раздел <strong>Secrets</strong> в AI Studio) и не передаётся в
            браузер.
          </p>

          <ol className="text-xs text-slate-700 space-y-2 list-decimal list-inside">
            <li>
              Создайте нового бота у <strong>@BotFather</strong> и скопируйте
              его токен.
            </li>
            <li>
              Добавьте переменную{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">
                TELEGRAM_BOT_TOKEN
              </code>{' '}
              в Secrets этого проекта, ваш ID в{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">
                TELEGRAM_ADMIN_ID
              </code>{' '}
              и (для оплаты криптой) токен Crypto Pay в{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">
                CRYPTOBOT_API_TOKEN
              </code>
              .
            </li>
            <li>
              После перезапуска сервер автоматически запустит бота в режиме{' '}
              <strong>polling</strong> или по webhook.
            </li>
          </ol>

          <div className="pt-3 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-700 mb-1">
              URL для Webhook (если нужен webhook вместо polling)
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 truncate">
                {status.webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => void copyWebhook()}
                aria-label="Скопировать URL вебхука"
                className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
              >
                {copiedWebhook ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {status.lastError && (
            <p className="text-xs text-red-600 font-medium">
              Ошибка Telegram API: {status.lastError}
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Telegram Mini App (/app)
            </h3>
            <span
              className={`text-xs font-medium ${
                status.miniAppPublic ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {status.miniAppPublic ? 'Публичный HTTPS' : 'Приватный dev-URL'}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {status.miniAppPublic
              ? 'Mini App открывается без входа в Google по кнопке меню и команде /app.'
              : 'Адрес ais-dev закрыт авторизацией Google, поэтому внутри Telegram просит вход. Можно без ПК и без оплаты загрузить код с телефона на Render / Koyeb (free tier) или опубликовать приложение (Publish) и вставить публичный HTTPS-адрес слева.'}
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 truncate">
              {status.miniAppUrl}
            </code>
            <button
              type="button"
              onClick={() => void copyMiniApp()}
              aria-label="Скопировать URL Mini App"
              className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
            >
              {copiedMiniApp ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          {onOpenMiniApp && (
            <button
              type="button"
              onClick={onOpenMiniApp}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              Открыть превью Mini App
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-blue-700" />
              Бесплатный хостинг 24/7 + Фри ИИ (0 ₽)
            </h3>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Без оплаты
            </span>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              <strong>Бесплатный ИИ:</strong> возьмите бесплатный ключ{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">
                GEMINI_API_KEY
              </code>{' '}
              в Google AI Studio — карта не нужна, используется бесплатный
              лимит Gemini.
            </li>
            <li>
              <strong>Бесплатный сервер 24/7:</strong> загрузите проект на
              GitHub и подключите на <strong>Render</strong> (Free Web Service),{' '}
              <strong>Koyeb</strong> (Free Eco) или <strong>Hugging Face Spaces</strong>{' '}
              (Node.js, порт <code className="font-mono">3000</code>).
            </li>
            <li>
              <strong>Чтобы сервер не засыпал:</strong> вставьте адрес{' '}
              <code className="font-mono">/api/health</code> ниже в бесплатный
              монитор <strong>UptimeRobot</strong> (пинг каждые 5 минут).
            </li>
          </ol>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 truncate">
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
              className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
            >
              {copiedHealth ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Автономный запуск на своём сервере
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Скачайте готовый файл <code className="font-mono">packfind-bot.mjs</code>{' '}
            со словарём 5–8 буквенных слов, алгоритмом оценки TON, проверкой
            Fragment/t.me, анимацией /find и оплатой в Telegram Stars.
          </p>
          <a
            href="/api/bot/export"
            download="packfind-bot.mjs"
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Скачать packfind-bot.mjs
          </a>
        </div>
      </section>
    </div>
  );
}
