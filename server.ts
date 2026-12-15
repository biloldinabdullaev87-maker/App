import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addWatchlistEntry,
  buildExportPackContent,
  buildReferralLink,
  buildRenewalReminderPayload,
  DEFAULT_MINI_APP_URL,
  DEFAULT_PERSONAL_FILTER,
  ensurePersonalFilter,
  findUsersNeedingRenewalReminder,
  getRemainingDays,
  getTariffUsdtPrice,
  grantFreeAccessByTarget,
  grantSubscription,
  hasActiveSubscription,
  isPublicHttpsMiniAppUrl,
  markUsernameLocked,
  normalizeMiniAppUrl,
  parseBulkPackLines,
  processBotInput,
  processSuccessfulPayment,
  removeWatchlistEntry,
  saveUsernameRecord,
  selectBroadcastTargets,
  upsertUsernameChecks,
} from './src/bot/engine.ts';
import {
  getEffectiveFilter,
  isValidUsername,
  matchesLengthMode,
  matchesPersonalFilter,
  normalizeFilterMask,
  normalizeFilterPrefix,
  normalizeUsername,
} from './src/bot/finder/candidates.ts';
import {
  buildGemButtons,
  buildWatchButton,
  formatDateRu,
  formatGemCardText,
  formatRichMessageHtml,
  normalizeQuery,
  toBoldItalicHtml,
} from './src/bot/formatter.ts';
import { generateAiChatReply } from './src/bot/ai-assistant.ts';
import {
  findSimilarTrackedHandles,
  recordFragmentPriceSnapshot,
} from './src/bot/fragment-tracker.ts';
import {
  detectBotLanguage,
  formatFragmentDropAlertMessage,
} from './src/bot/i18n.ts';
import { checkSingleUsername, runGemSearch } from './src/bot/finder/search.ts';
import { createInitialStore } from './src/bot/seed.ts';
import { generateStandaloneBotScript } from './src/bot/standaloneTemplate.ts';
import {
  clampInt,
  clampNumber,
  isSafeHttpUrl,
  sanitizeAccessKeyCode,
  SYNTHETIC_DEMO_IDS,
  timingSafeCompareStrings,
  verifyCryptoBotSignature,
  verifyTelegramInitData,
} from './src/bot/telegramAuth.ts';
import type {
  AccessKey,
  BotAction,
  BotInlineButton,
  BotStoreData,
  BotUser,
  BroadcastAudience,
  CryptoInvoiceRecord,
  GemCardPayload,
  PackEntry,
  PersonalFilterConfig,
  TariffPlan,
  UsernameCheckRecord,
  UsernameLengthMode,
  UsernamePattern,
  WatchlistEntry,
} from './src/bot/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'bot-store.json');

const RAW_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
const BOT_TOKEN =
  RAW_TOKEN && RAW_TOKEN !== 'MY_TELEGRAM_BOT_TOKEN' ? RAW_TOKEN : '';
const RAW_CRYPTOBOT = process.env.CRYPTOBOT_API_TOKEN?.trim() || '';
const CRYPTOBOT_TOKEN =
  RAW_CRYPTOBOT && RAW_CRYPTOBOT !== 'MY_CRYPTOBOT_TOKEN' ? RAW_CRYPTOBOT : '';
const ADMIN_IDS = (process.env.TELEGRAM_ADMIN_ID || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const WEBHOOK_SECRET = process.env.BOT_WEBHOOK_SECRET?.trim() || '';
const APP_URL = process.env.APP_URL?.trim() || '';
const ENV_MINI_APP_URL = process.env.MINI_APP_URL?.trim() || '';
const ENV_SHARED_URL = (
  process.env.SHARED_APP_URL ||
  process.env.PUBLIC_APP_URL ||
  ''
).trim();
const EFFECT_PARTY_ID = '5046509860389126442';

let detectedPublicMiniAppUrl = '';

function isPublicHttpsUrl(url?: string | null): boolean {
  return isPublicHttpsMiniAppUrl(url);
}

function deriveSharedCandidateUrl(): string {
  if (isPublicHttpsUrl(store?.settings?.miniAppUrl)) {
    return normalizeMiniAppUrl(store.settings.miniAppUrl);
  }
  if (isPublicHttpsUrl(DEFAULT_MINI_APP_URL)) {
    return normalizeMiniAppUrl(DEFAULT_MINI_APP_URL);
  }
  if (isPublicHttpsUrl(ENV_SHARED_URL)) {
    return normalizeMiniAppUrl(ENV_SHARED_URL);
  }
  if (APP_URL.includes('://ais-dev-')) {
    return normalizeMiniAppUrl(APP_URL.replace('://ais-dev-', '://ais-pre-'));
  }
  if (isPublicHttpsUrl(APP_URL)) {
    return normalizeMiniAppUrl(APP_URL);
  }
  return '';
}

async function isPublicHealthReachable(candidateUrl: string): Promise<{
  reachable: boolean;
  reason?: string;
}> {
  const normalized = normalizeMiniAppUrl(candidateUrl);
  if (!isPublicHttpsUrl(normalized)) {
    return {
      reachable: false,
      reason: 'Нужен публичный HTTPS-адрес (не ais-dev и не HTTP).',
    };
  }
  try {
    const parsed = new URL(normalized);
    const res = await fetch(`${parsed.origin}/api/health`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    });
    const loc = res.headers.get('location') || '';
    if (res.status >= 300 && res.status < 400) {
      if (loc.includes('accounts.google.com') || loc.includes('ServiceLogin')) {
        return {
          reachable: false,
          reason:
            'Адрес закрыт входом Google. Нажмите Publish в AI Studio или вставьте домен Render / Koyeb / Railway.',
        };
      }
      return {
        reachable: false,
        reason: `Сервер перенаправляет (HTTP ${res.status}) — нужен прямой публичный доступ без авторизации.`,
      };
    }
    if (!res.ok) {
      return {
        reachable: false,
        reason: `Сервер вернул HTTP ${res.status}. Проверьте, что приложение опубликовано и запущено.`,
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        reachable: false,
        reason: 'Ответ не является API приложения (возможно, открывается страница входа).',
      };
    }
    const json = (await res.json()) as { ok?: boolean };
    if (json && json.ok === true) {
      return { reachable: true };
    }
    return {
      reachable: false,
      reason: 'Сервер ответил, но не подтвердил готовность Mini App.',
    };
  } catch (err) {
    return {
      reachable: false,
      reason:
        err instanceof Error
          ? `Не удалось проверить адрес: ${err.message}`
          : 'Сетевая ошибка при проверке публичного адреса.',
    };
  }
}

function isSyntheticSeedId(id: string): boolean {
  return !/^\d+$/.test(id) || id.startsWith('10020030');
}

async function notifyGrantedUser(user: BotUser | null | undefined): Promise<void> {
  if (!user || !BOT_TOKEN || isSyntheticSeedId(user.telegramId)) return;
  const expiry = user.subscriptionExpiresAt
    ? formatDateRu(user.subscriptionExpiresAt)
    : 'активна';
  const msgText = [
    '🎁 Вам выдана бесплатная подписка!',
    '━━━━━━━━━━',
    `Тариф: ${user.activePlanName || 'Доступ'}`,
    `Действует до: ${expiry}`,
    '',
    'Теперь открыты /find, /check и личные фильтры.',
  ].join('\n');
  await sendWithOptionalEffect(
    user.telegramId,
    formatRichMessageHtml(msgText),
    [
      [
        { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
        { text: '🎯 Фильтры', callbackData: 'cmd:filters' },
      ],
    ],
    true,
  );
}

function loadStore(): BotStoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as BotStoreData;
      if (parsed && parsed.settings && Array.isArray(parsed.pack)) {
        // Ensure new fields exist on older store files
        parsed.checks ??= [];
        parsed.saved ??= [];
        parsed.processedUpdates ??= [];
        parsed.watchlist ??= [];
        parsed.cryptoInvoices ??= [];
        parsed.fragmentPriceHistory ??= {};
        parsed.fragmentAlerts ??= [];
        if (Object.keys(parsed.fragmentPriceHistory).length === 0) {
          const seeded = createInitialStore();
          parsed.fragmentPriceHistory = seeded.fragmentPriceHistory ?? {};
          if (parsed.fragmentAlerts.length === 0) {
            parsed.fragmentAlerts = seeded.fragmentAlerts ?? [];
          }
          if (parsed.watchlist.length === 0) {
            parsed.watchlist = seeded.watchlist ?? [];
          }
          saveStore(parsed);
        }
        parsed.settings.autoEnabled ??= false;
        parsed.settings.autoIntervalMinutes ??= 10;
        parsed.settings.aiChatEnabled ??= true;
        parsed.settings.aiReplyInGroups ??= true;
        const hadAutoTrialField =
          typeof parsed.settings.autoTrialHours === 'number';
        parsed.settings.autoTrialHours ??= 0;
        if (Array.isArray(parsed.users)) {
          for (const u of parsed.users) {
            u.referredBy ??= null;
            u.referralRewarded ??= false;
            u.referralCount ??= 0;
            u.referralDaysEarned ??= 0;
            u.renewalReminderSentForExpiry ??= null;
            u.trialClaimed ??= false;
            u.personalFilter ??= { ...DEFAULT_PERSONAL_FILTER };
            u.personalFilter.lengthMode ??= 'any';
          }
        }
        if (Array.isArray(parsed.tariffs)) {
          for (const t of parsed.tariffs) {
            if (typeof t.usdtPrice !== 'number' || t.usdtPrice <= 0) {
              t.usdtPrice = getTariffUsdtPrice(t);
            }
          }
        }

        let migrated = false;
        if (!hadAutoTrialField && parsed.settings.freeTrialSearches === 0) {
          parsed.settings.freeTrialSearches = 1;
          migrated = true;
        }
        if (
          Array.isArray(parsed.tariffs) &&
          parsed.tariffs.length === 1 &&
          parsed.tariffs[0]?.id === 'plan_month' &&
          !parsed.tariffs.some((t) => t.id === 'plan_week')
        ) {
          parsed.tariffs.unshift({
            id: 'plan_week',
            name: 'Подписка · 1 неделя',
            audience: 'Безлимитный доступ к /find, /check и Mini App на 7 дней',
            durationDays: 7,
            starsPrice: 25,
            rubPrice: 50,
            usdtPrice: 0.5,
            maxSearchesPerDay: null,
            active: true,
          });
          if (parsed.settings.texts?.paywall?.includes('150 ⭐ в месяц')) {
            parsed.settings.texts.paywall =
              'Доступ к поиску по пачке платный — от 25 ⭐ за неделю или 150 ⭐ в месяц. Оплатите ниже в Telegram Stars, криптовалютой (@CryptoBot), пригласите друга (/ref) или активируйте ключ: /activate КЛЮЧ';
          }
          if (parsed.settings.texts?.welcome?.includes('(150 ⭐ / мес)')) {
            parsed.settings.texts.welcome = parsed.settings.texts.welcome.replace(
              '(150 ⭐ / мес)',
              '(25 ⭐ / нед · 150 ⭐ / мес)',
            );
          }
          migrated = true;
        }
        if (parsed.settings.botName === 'Five Letter Gem Hunter · PayBot') {
          parsed.settings.botName = 'Gem Hunter · 5–8 букв & ИИ';
          migrated = true;
        }
        if (migrated) {
          saveStore(parsed);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load bot-store.json, seeding defaults:', err);
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(data: BotStoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: BotStoreData = loadStore();

function resolvePublicMiniAppUrl(): string {
  const custom = (store.settings.miniAppUrl || '').trim();
  if (isPublicHttpsUrl(custom)) return normalizeMiniAppUrl(custom);
  if (isPublicHttpsUrl(ENV_MINI_APP_URL)) return normalizeMiniAppUrl(ENV_MINI_APP_URL);
  if (isPublicHttpsUrl(DEFAULT_MINI_APP_URL)) return normalizeMiniAppUrl(DEFAULT_MINI_APP_URL);
  if (APP_URL) {
    const candidate = normalizeMiniAppUrl(APP_URL);
    if (isPublicHttpsUrl(candidate)) return candidate;
  }
  if (isPublicHttpsUrl(detectedPublicMiniAppUrl)) {
    return normalizeMiniAppUrl(detectedPublicMiniAppUrl);
  }
  return '';
}

interface TelegramStatus {
  tokenConfigured: boolean;
  botUsername: string | null;
  mode: 'polling' | 'webhook' | 'standby';
  webhookUrl: string;
  miniAppUrl: string;
  miniAppPublic: boolean;
  isPrivateDevUrl: boolean;
  suggestedMiniAppUrl?: string;
  lastError: string | null;
}

const initialPublicMiniApp = resolvePublicMiniAppUrl();

const tgStatus: TelegramStatus = {
  tokenConfigured: Boolean(BOT_TOKEN),
  botUsername: null,
  mode: 'standby',
  webhookUrl: APP_URL
    ? `${APP_URL.replace(/\/$/, '')}/api/telegram/webhook`
    : '/api/telegram/webhook',
  miniAppUrl:
    initialPublicMiniApp ||
    (APP_URL ? `${APP_URL.replace(/\/$/, '')}/miniapp` : '/?miniapp=1'),
  miniAppPublic: Boolean(initialPublicMiniApp),
  isPrivateDevUrl: APP_URL.includes('://ais-dev-') && !initialPublicMiniApp,
  suggestedMiniAppUrl: deriveSharedCandidateUrl() || undefined,
  lastError: null,
};

async function syncTelegramMenuButton(): Promise<void> {
  const publicUrl = resolvePublicMiniAppUrl();
  tgStatus.miniAppUrl =
    publicUrl ||
    (APP_URL ? `${APP_URL.replace(/\/$/, '')}/miniapp` : '/?miniapp=1');
  tgStatus.miniAppPublic = Boolean(publicUrl);
  tgStatus.isPrivateDevUrl = APP_URL.includes('://ais-dev-') && !publicUrl;
  tgStatus.suggestedMiniAppUrl = deriveSharedCandidateUrl() || undefined;

  if (!BOT_TOKEN) return;
  if (publicUrl) {
    await callTelegramApi('setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: 'Mini App',
        web_app: { url: publicUrl },
      },
    });
  } else {
    await callTelegramApi('setChatMenuButton', {
      menu_button: {
        type: 'commands',
      },
    });
  }
}

function toReplyMarkup(buttons?: BotInlineButton[][]) {
  if (!buttons || buttons.length === 0) return undefined;
  const rows = buttons
    .map((row) =>
      row
        .map((btn) => {
          if (btn.webAppUrl) {
            if (!btn.webAppUrl.startsWith('https://')) return null;
            return { text: btn.text, web_app: { url: btn.webAppUrl } };
          }
          if (btn.url) {
            return { text: btn.text, url: btn.url };
          }
          return { text: btn.text, callback_data: btn.callbackData || 'noop' };
        })
        .filter((b): b is NonNullable<typeof b> => b !== null),
    )
    .filter((row) => row.length > 0);
  if (rows.length === 0) return undefined;
  return { inline_keyboard: rows };
}

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; result?: Record<string, unknown>; description?: string }> {
  if (!BOT_TOKEN) {
    return { ok: false, description: 'TELEGRAM_BOT_TOKEN не настроен' };
  }
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as {
    ok: boolean;
    result?: Record<string, unknown>;
    description?: string;
  };
}

async function sendWithOptionalEffect(
  chatId: number | string,
  html: string,
  buttons?: BotInlineButton[][],
  useEffect = false,
): Promise<{ ok: boolean; result?: Record<string, unknown>; description?: string }> {
  const basePayload: Record<string, unknown> = {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: toReplyMarkup(buttons) } : {}),
  };

  if (useEffect) {
    const res = await callTelegramApi('sendMessage', {
      ...basePayload,
      message_effect_id: EFFECT_PARTY_ID,
    });
    if (res.ok) return res;
  }
  return callTelegramApi('sendMessage', basePayload);
}

async function sendTelegramDocument(
  chatId: number | string,
  filename: string,
  content: string,
  captionHtml: string,
  buttons?: BotInlineButton[][],
): Promise<{ ok: boolean; description?: string }> {
  if (!BOT_TOKEN) {
    return { ok: false, description: 'TELEGRAM_BOT_TOKEN не настроен' };
  }
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append(
    'document',
    new Blob([content], { type: 'text/plain;charset=utf-8' }),
    filename,
  );
  form.append('caption', captionHtml);
  form.append('parse_mode', 'HTML');
  const markup = toReplyMarkup(buttons);
  if (markup) {
    form.append('reply_markup', JSON.stringify(markup));
  }
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendDocument`, {
    method: 'POST',
    body: form,
  });
  return (await res.json()) as { ok: boolean; description?: string };
}

async function callCryptoBotApi(
  method: string,
  payload: Record<string, unknown>,
): Promise<{
  ok: boolean;
  result?: Record<string, unknown>;
  error?: { name?: string };
}> {
  if (!CRYPTOBOT_TOKEN) {
    return { ok: false, error: { name: 'CRYPTOBOT_TOKEN_MISSING' } };
  }
  try {
    const res = await fetch(`https://pay.crypt.bot/api/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Crypto-Pay-API-Token': CRYPTOBOT_TOKEN,
      },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as {
      ok: boolean;
      result?: Record<string, unknown>;
      error?: { name?: string };
    };
  } catch {
    return { ok: false, error: { name: 'CRYPTOBOT_NETWORK_ERROR' } };
  }
}

async function createCryptoInvoiceForUser(
  telegramId: string,
  tariff: TariffPlan,
): Promise<{ record: CryptoInvoiceRecord; error?: string }> {
  const amountUsdt = getTariffUsdtPrice(tariff);
  if (CRYPTOBOT_TOKEN) {
    const resp = await callCryptoBotApi('createInvoice', {
      currency_type: 'crypto',
      asset: 'USDT',
      amount: String(amountUsdt),
      description: `${tariff.name} · ${store.settings.botName}`,
      payload: `crypto:${tariff.id}:${telegramId}`,
      expires_in: 3600,
    });
    if (resp.ok && resp.result) {
      const r = resp.result;
      const invoiceId = String(r.invoice_id || `cb_${Date.now()}`);
      const payUrl = String(
        r.bot_invoice_url || r.mini_app_invoice_url || r.pay_url || '',
      );
      const record: CryptoInvoiceRecord = {
        invoiceId,
        telegramId,
        tariffId: tariff.id,
        amountUsdt,
        payUrl,
        status: 'active',
        createdAt: new Date().toISOString(),
        paidAt: null,
        isSimulated: false,
      };
      store = {
        ...store,
        cryptoInvoices: [record, ...(store.cryptoInvoices ?? [])].slice(0, 200),
      };
      saveStore(store);
      return { record };
    }
    return {
      record: {
        invoiceId: `err_${Date.now()}`,
        telegramId,
        tariffId: tariff.id,
        amountUsdt,
        payUrl: '',
        status: 'expired',
        createdAt: new Date().toISOString(),
        isSimulated: true,
      },
      error: resp.error?.name || 'Не удалось создать счёт @CryptoBot',
    };
  }

  const record: CryptoInvoiceRecord = {
    invoiceId: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    telegramId,
    tariffId: tariff.id,
    amountUsdt,
    payUrl: '',
    status: 'active',
    createdAt: new Date().toISOString(),
    paidAt: null,
    isSimulated: true,
  };
  store = {
    ...store,
    cryptoInvoices: [record, ...(store.cryptoInvoices ?? [])].slice(0, 200),
  };
  saveStore(store);
  return { record };
}

async function verifyAndFulfillCryptoInvoice(
  invoiceId: string,
  opts?: { forceSimulatedPaid?: boolean; expectedTelegramId?: string },
): Promise<{
  ok: boolean;
  alreadyPaid?: boolean;
  status: 'paid' | 'active' | 'expired' | 'not_found' | 'forbidden';
  record?: CryptoInvoiceRecord;
  actions?: BotAction[];
}> {
  const list = store.cryptoInvoices ?? [];
  const record = list.find((inv) => inv.invoiceId === invoiceId);
  if (!record) {
    return { ok: false, status: 'not_found' };
  }
  if (opts?.expectedTelegramId && record.telegramId !== opts.expectedTelegramId) {
    return { ok: false, status: 'forbidden', record };
  }
  if (record.status === 'paid') {
    return { ok: true, alreadyPaid: true, status: 'paid', record };
  }

  let isPaidNow = false;
  if (record.isSimulated) {
    isPaidNow = Boolean(opts?.forceSimulatedPaid);
  } else if (CRYPTOBOT_TOKEN) {
    const resp = await callCryptoBotApi('getInvoices', {
      invoice_ids: record.invoiceId,
    });
    const items =
      resp.ok && resp.result && Array.isArray(resp.result.items)
        ? (resp.result.items as { status?: string }[])
        : [];
    const status = items[0]?.status;
    if (status === 'paid') {
      isPaidNow = true;
    } else if (status === 'expired') {
      store = {
        ...store,
        cryptoInvoices: (store.cryptoInvoices ?? []).map((inv) =>
          inv.invoiceId === invoiceId ? { ...inv, status: 'expired' } : inv,
        ),
      };
      saveStore(store);
      return { ok: false, status: 'expired', record };
    }
  }

  if (!isPaidNow) {
    return { ok: false, status: 'active', record };
  }

  const paidAt = new Date().toISOString();
  const updatedRecord: CryptoInvoiceRecord = {
    ...record,
    status: 'paid',
    paidAt,
  };
  store = {
    ...store,
    cryptoInvoices: (store.cryptoInvoices ?? []).map((inv) =>
      inv.invoiceId === invoiceId ? updatedRecord : inv,
    ),
  };
  const paidResult = processSuccessfulPayment(
    store,
    record.telegramId,
    record.tariffId,
  );
  store = paidResult.store;
  saveStore(store);
  return {
    ok: true,
    alreadyPaid: false,
    status: 'paid',
    record: updatedRecord,
    actions: paidResult.actions,
  };
}

function watchStatusLabelRu(status: WatchlistEntry['lastStatus']): string {
  if (status === 'free') return '🟢 Свободен на Fragment/t.me';
  if (status === 'fragment') return '🟣 Выставлен на Fragment';
  if (status === 'locked') return '⛔ Ограничен Telegram';
  if (status === 'taken') return '🔴 Занят в Telegram';
  return '⏳ Ожидает проверки';
}

async function runWatchlistChecks(opts?: {
  ownerTelegramId?: string;
  onlyUsername?: string;
  minIntervalMs?: number;
  notifyTelegram?: boolean;
  maxItems?: number;
}): Promise<{
  checkedCount: number;
  alerts: { entry: WatchlistEntry; status: 'free' | 'fragment' }[];
  details: { username: string; status: WatchlistEntry['lastStatus']; note: string }[];
}> {
  const list = store.watchlist ?? [];
  const nowMs = Date.now();
  const minInterval = opts?.minIntervalMs ?? 0;
  const maxItems = opts?.maxItems ?? 6;

  const candidates = list
    .filter((w) => {
      if (opts?.ownerTelegramId && w.ownerTelegramId !== opts.ownerTelegramId) {
        return false;
      }
      if (opts?.onlyUsername && w.username !== opts.onlyUsername) {
        return false;
      }
      if (minInterval > 0 && w.lastCheckedAt) {
        const age = nowMs - new Date(w.lastCheckedAt).getTime();
        if (age < minInterval) return false;
      }
      return true;
    })
    .slice(0, maxItems);

  const alerts: { entry: WatchlistEntry; status: 'free' | 'fragment' }[] = [];
  const details: {
    username: string;
    status: WatchlistEntry['lastStatus'];
    note: string;
  }[] = [];

  for (const item of candidates) {
    try {
      const previouslyLocked = store.checks.find(
        (c) => c.username === item.username && c.status === 'locked',
      );
      const res = previouslyLocked
        ? {
            username: item.username,
            ton: previouslyLocked.estimateTon,
            isWord: previouslyLocked.isWord,
            status: 'locked' as const,
            confirmed: true,
            note: previouslyLocked.note,
          }
        : await checkSingleUsername(item.username);

      if (!previouslyLocked) {
        store = upsertUsernameChecks(store, recordsFromSearch([res]));
      }

      const fragOutcome =
        'fragmentPriceTon' in res && typeof res.fragmentPriceTon === 'number'
          ? recordFragmentPriceSnapshot(store, {
              username: item.username,
              priceTon: res.fragmentPriceTon,
              status: res.status,
            })
          : { store, alert: null, similarMatches: [] };
      store = fragOutcome.store;

      const prevStatus = item.lastStatus;
      const nowIso = new Date().toISOString();
      const becameHot =
        (res.status === 'free' || res.status === 'fragment') &&
        (prevStatus === 'taken' ||
          prevStatus === 'unknown' ||
          prevStatus !== res.status ||
          !item.notifiedAt);

      const updatedWatch = (store.watchlist ?? []).find((w) => w.id === item.id);
      const updatedEntry: WatchlistEntry = {
        ...(updatedWatch || item),
        lastStatus: res.status,
        lastCheckedAt: nowIso,
        notifiedAt: becameHot ? nowIso : item.notifiedAt,
      };

      store = {
        ...store,
        watchlist: (store.watchlist ?? []).map((w) =>
          w.id === item.id ? updatedEntry : w,
        ),
      };
      details.push({
        username: item.username,
        status: res.status,
        note: res.note,
      });

      if (fragOutcome.alert && opts?.notifyTelegram && BOT_TOKEN && !isSyntheticSeedId(item.ownerTelegramId)) {
        const ownerUser = store.users.find((u) => u.telegramId === item.ownerTelegramId);
        const ownerLang = ownerUser?.lang === 'en' ? 'en' : 'ru';
        const dropText = formatFragmentDropAlertMessage({
          lang: ownerLang,
          username: fragOutcome.alert.username,
          previousPriceTon: fragOutcome.alert.previousPriceTon,
          currentPriceTon: fragOutcome.alert.currentPriceTon,
          dropPercent: fragOutcome.alert.dropPercent,
          similarTo: fragOutcome.alert.similarTo,
        });
        await sendWithOptionalEffect(
          item.ownerTelegramId,
          formatRichMessageHtml(dropText),
          [
            [
              {
                text: ownerLang === 'en' ? '🟣 Open Fragment' : '🟣 Открыть Fragment',
                url: `https://fragment.com/username/${item.username}`,
              },
            ],
          ],
          true,
        );
      }

      if (becameHot && (res.status === 'free' || res.status === 'fragment')) {
        alerts.push({ entry: updatedEntry, status: res.status });
        if (
          opts?.notifyTelegram &&
          BOT_TOKEN &&
          !isSyntheticSeedId(item.ownerTelegramId)
        ) {
          const alertHeader =
            res.status === 'free'
              ? `🚨 СНАЙПЕР: @${item.username} ОСВОБОДИЛСЯ!`
              : `🟣 СНАЙПЕР: @${item.username} появился на Fragment!`;
          const alertText = [
            alertHeader,
            '━━━━━━━━━━',
            formatGemCardText(res),
          ].join('\n');
          const buttons: BotInlineButton[][] =
            res.status === 'free'
              ? buildGemButtons(item.username)
              : [
                  [
                    {
                      text: '🟣 Открыть Fragment',
                      url: `https://fragment.com/username/${item.username}`,
                    },
                    {
                      text: '🔕 Убрать из слежки',
                      callbackData: `unwatch:${item.username}`,
                    },
                  ],
                ];
          await sendWithOptionalEffect(
            item.ownerTelegramId,
            formatRichMessageHtml(alertText),
            buttons,
            true,
          );
        }
      }
    } catch {
      // Skip transient network error for this entry
    }
  }

  if (candidates.length > 0) {
    saveStore(store);
  }
  return { checkedCount: candidates.length, alerts, details };
}

const activeSearchChats = new Set<string>();

function isDuplicateUpdate(updateId: number): boolean {
  const cutoff = Date.now() - 7 * 86_400_000;
  store.processedUpdates = store.processedUpdates.filter(
    (u) => new Date(u.createdAt).getTime() >= cutoff,
  );
  if (store.processedUpdates.some((u) => u.id === updateId)) {
    return true;
  }
  store.processedUpdates.push({
    id: updateId,
    createdAt: new Date().toISOString(),
  });
  if (store.processedUpdates.length > 2000) {
    store.processedUpdates = store.processedUpdates.slice(-2000);
  }
  return false;
}

function buildKnownSet(): Set<string> {
  return new Set(store.checks.map((c) => c.username));
}

function recordsFromSearch(
  results: {
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    confirmed: boolean;
    note: string;
    fragmentPriceTon?: number | null;
  }[],
): UsernameCheckRecord[] {
  const nowIso = new Date().toISOString();
  for (const r of results) {
    if (
      r.status === 'fragment' &&
      typeof r.fragmentPriceTon === 'number' &&
      r.fragmentPriceTon > 0
    ) {
      store = recordFragmentPriceSnapshot(store, {
        username: r.username,
        priceTon: r.fragmentPriceTon,
        status: 'fragment',
      }).store;
    }
  }
  return results.map((r) => ({
    username: r.username,
    estimateTon: r.ton,
    isWord: r.isWord,
    status: r.status,
    confirmed: r.confirmed,
    skipped: false,
    note: r.note,
    fragmentPriceTon: r.fragmentPriceTon ?? null,
    checkedAt: nowIso,
  }));
}

async function executeTelegramActions(
  chatId: number | string,
  actions: BotAction[],
  opts: {
    telegramId: string;
    sourceMessageId?: number;
    isPrivateChat?: boolean;
  },
): Promise<void> {
  const chatKey = String(chatId);

  for (const action of actions) {
    if (action.type === 'send_message') {
      await sendWithOptionalEffect(chatId, action.html, action.buttons, false);
    } else if (action.type === 'notify_user') {
      if (!isSyntheticSeedId(action.telegramId)) {
        await sendWithOptionalEffect(
          action.telegramId,
          action.html,
          action.buttons,
          true,
        );
      }
    } else if (action.type === 'edit_message') {
      if (opts.sourceMessageId) {
        await callTelegramApi('editMessageText', {
          chat_id: chatId,
          message_id: opts.sourceMessageId,
          text: action.html,
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          ...(action.buttons
            ? { reply_markup: toReplyMarkup(action.buttons) }
            : {}),
        });
      } else {
        await sendWithOptionalEffect(chatId, action.html, action.buttons, false);
      }
    } else if (action.type === 'save_username') {
      if (opts.sourceMessageId && action.editMessage) {
        await callTelegramApi('editMessageText', {
          chat_id: chatId,
          message_id: opts.sourceMessageId,
          text: toBoldItalicHtml(`⏳ Сохраняю @${action.username}…`),
          parse_mode: 'HTML',
        });
      }
      const saved = saveUsernameRecord(store, {
        username: action.username,
        telegramId: opts.telegramId,
      });
      store = saved.store;
      saveStore(store);

      const text = saved.alreadySaved
        ? `✅ @${saved.record.username} уже сохранён: ${saved.record.link}`
        : `✅ @${saved.record.username} сохранён в подборку: ${saved.record.link}`;
      const html = formatRichMessageHtml(text);

      if (opts.sourceMessageId && action.editMessage) {
        await callTelegramApi('editMessageText', {
          chat_id: chatId,
          message_id: opts.sourceMessageId,
          text: html,
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        });
      } else {
        await sendWithOptionalEffect(chatId, html, undefined, false);
      }
      if (!saved.alreadySaved) {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: '🎉',
        });
      }
    } else if (action.type === 'run_live_check') {
      await callTelegramApi('sendChatAction', {
        chat_id: chatId,
        action: 'typing',
      });
      const sent = await sendWithOptionalEffect(
        chatId,
        action.checkingHtml,
        undefined,
        false,
      );
      const waitMsgId =
        sent.ok && sent.result && typeof sent.result.message_id === 'number'
          ? sent.result.message_id
          : null;

      try {
        const previouslyLocked = store.checks.find(
          (c) => c.username === action.username && c.status === 'locked',
        );
        const res = previouslyLocked
          ? {
              username: action.username,
              ton: previouslyLocked.estimateTon,
              isWord: previouslyLocked.isWord,
              status: 'locked' as const,
              confirmed: true,
              note: previouslyLocked.note || 'Ограничен Telegram (недоступен к применению)',
            }
          : await checkSingleUsername(action.username);
        if (!previouslyLocked) {
          store = upsertUsernameChecks(store, recordsFromSearch([res]));
          saveStore(store);
        }

        const cardText = formatGemCardText(res);
        const cardHtml = formatRichMessageHtml(cardText);
        const buttons =
          res.status === 'free'
            ? buildGemButtons(res.username)
            : res.status === 'taken' || res.status === 'fragment'
              ? buildWatchButton(res.username)
              : undefined;

        if (waitMsgId !== null) {
          await callTelegramApi('editMessageText', {
            chat_id: chatId,
            message_id: waitMsgId,
            text: cardHtml,
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            ...(buttons ? { reply_markup: toReplyMarkup(buttons) } : {}),
          });
        } else {
          await sendWithOptionalEffect(chatId, cardHtml, buttons, false);
        }
      } catch {
        const errHtml = toBoldItalicHtml(
          'Не удалось проверить Fragment/t.me. Попробуйте чуть позже.',
        );
        if (waitMsgId !== null) {
          await callTelegramApi('editMessageText', {
            chat_id: chatId,
            message_id: waitMsgId,
            text: errHtml,
            parse_mode: 'HTML',
          });
        }
      }
    } else if (action.type === 'run_live_find') {
      if (activeSearchChats.has(chatKey)) {
        await sendWithOptionalEffect(
          chatId,
          toBoldItalicHtml('Поиск уже идёт, подождите…'),
          undefined,
          false,
        );
        continue;
      }
      activeSearchChats.add(chatKey);

      const sent = await sendWithOptionalEffect(
        chatId,
        action.searchingHtml,
        undefined,
        false,
      );
      const waitMsgId =
        sent.ok && sent.result && typeof sent.result.message_id === 'number'
          ? sent.result.message_id
          : null;

      let stopAnim = false;
      const progress = { checked: 0 };

      const animPromise = (async () => {
        const frames = ['🔎', '🔍'];
        let i = 0;
        const start = Date.now();
        while (!stopAnim && waitMsgId !== null) {
          await new Promise((r) => setTimeout(r, 1500));
          if (stopAnim) break;
          const filled = Math.min(
            6,
            Math.floor(((Date.now() - start) / 18000) * 6) + 1,
          );
          const bar = '▰'.repeat(filled) + '▱'.repeat(6 - filled);
          await callTelegramApi('sendChatAction', {
            chat_id: chatId,
            action: 'typing',
          });
          await callTelegramApi('editMessageText', {
            chat_id: chatId,
            message_id: waitMsgId,
            text: toBoldItalicHtml(
              `${action.searchingText}\n${frames[i % 2]} ${bar}  проверено ${progress.checked}`,
            ),
            parse_mode: 'HTML',
          });
          i += 1;
        }
      })();

      try {
        const outcome = await runGemSearch({
          minTon: action.minTon,
          wordsOnly: action.wordsOnly,
          pattern: action.pattern,
          lengthMode: action.lengthMode,
          prefix: action.prefix,
          mask: action.mask,
          knownUsernames: buildKnownSet(),
          want: 5,
          maxChecks: 12,
          budgetMs: 18_000,
          onProgress: (p) => {
            progress.checked = p.checked;
          },
        });

        stopAnim = true;
        await animPromise;

        store = upsertUsernameChecks(store, recordsFromSearch(outcome.allChecked));
        saveStore(store);

        if (outcome.warning) {
          await sendWithOptionalEffect(
            chatId,
            formatRichMessageHtml(outcome.warning),
            undefined,
            false,
          );
        }

        if (outcome.found.length > 0) {
          if (waitMsgId !== null) {
            await callTelegramApi('deleteMessage', {
              chat_id: chatId,
              message_id: waitMsgId,
            });
          }
          for (const item of outcome.found) {
            const cardText = formatGemCardText(item);
            await sendWithOptionalEffect(
              chatId,
              formatRichMessageHtml(cardText),
              buildGemButtons(item.username),
              Boolean(opts.isPrivateChat),
            );
          }
        } else if (waitMsgId !== null) {
          await callTelegramApi('editMessageText', {
            chat_id: chatId,
            message_id: waitMsgId,
            text: action.missHtml,
            parse_mode: 'HTML',
            reply_markup: toReplyMarkup(action.missButtons),
          });
        } else {
          await sendWithOptionalEffect(
            chatId,
            action.missHtml,
            action.missButtons,
            false,
          );
        }
      } catch {
        stopAnim = true;
        await animPromise;
        if (waitMsgId !== null) {
          await callTelegramApi('editMessageText', {
            chat_id: chatId,
            message_id: waitMsgId,
            text: toBoldItalicHtml('Что-то пошло не так. Попробуйте ещё раз.'),
            parse_mode: 'HTML',
          });
        }
      } finally {
        stopAnim = true;
        activeSearchChats.delete(chatKey);
      }
    } else if (action.type === 'send_searching_then_resolve') {
      const sent = await sendWithOptionalEffect(
        chatId,
        action.searchingHtml,
        undefined,
        false,
      );
      const messageId =
        sent.ok && sent.result && typeof sent.result.message_id === 'number'
          ? sent.result.message_id
          : null;

      await callTelegramApi('sendChatAction', {
        chat_id: chatId,
        action: 'typing',
      });
      const waitMs = Math.min(Math.max(action.delayMs, 200), 2000);
      await new Promise((resolve) => setTimeout(resolve, waitMs));

      if (action.found) {
        if (messageId !== null) {
          await callTelegramApi('deleteMessage', {
            chat_id: chatId,
            message_id: messageId,
          });
        }
        if (action.cards && action.cards.length > 0) {
          for (const card of action.cards) {
            await sendWithOptionalEffect(
              chatId,
              card.html,
              card.buttons,
              Boolean(opts.isPrivateChat),
            );
          }
        } else {
          await sendWithOptionalEffect(
            chatId,
            action.resultHtml,
            undefined,
            Boolean(opts.isPrivateChat),
          );
        }
      } else if (messageId !== null) {
        await callTelegramApi('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: action.missHtml,
          parse_mode: 'HTML',
          ...(action.missButtons
            ? { reply_markup: toReplyMarkup(action.missButtons) }
            : {}),
        });
      } else {
        await sendWithOptionalEffect(
          chatId,
          action.missHtml,
          action.missButtons,
          false,
        );
      }
    } else if (action.type === 'send_invoice') {
      const invoiceRes = await callTelegramApi('sendInvoice', {
        chat_id: chatId,
        title: action.title,
        description: action.description,
        payload: action.payload,
        currency: 'XTR',
        prices: [{ label: action.tariff.name, amount: action.amountStars }],
      });
      if (!invoiceRes.ok) {
        await sendWithOptionalEffect(chatId, action.fallbackHtml, undefined, false);
      }
    } else if (action.type === 'send_document') {
      const docRes = await sendTelegramDocument(
        chatId,
        action.filename,
        action.content,
        action.captionHtml,
        action.buttons,
      );
      if (!docRes.ok) {
        await sendWithOptionalEffect(
          chatId,
          toBoldItalicHtml(
            `${action.caption}\n\nНе удалось прикрепить файл в чат, вот первые строки:\n${action.content.split('\n').slice(0, 12).join('\n')}`,
          ),
          action.buttons,
          false,
        );
      }
    } else if (action.type === 'watch_check_now') {
      const checkRes = await runWatchlistChecks({
        ownerTelegramId: opts.telegramId,
        onlyUsername: action.username,
        notifyTelegram: false,
      });
      if (checkRes.details.length === 0) {
        await sendWithOptionalEffect(
          chatId,
          toBoldItalicHtml('В списке слежки пока нет юзернеймов. Добавьте: /watch @username'),
          undefined,
          false,
        );
      } else {
        const lines = checkRes.details.map(
          (d) => `• @${d.username} — ${watchStatusLabelRu(d.status)}`,
        );
        const alertNote =
          checkRes.alerts.length > 0
            ? '\n\n🚨 Есть свободные или выставленные на Fragment! Нажмите на юз ниже.'
            : '\n\n🔔 Бот продолжит проверять их в фоне и сразу пришлёт пуш, если статус изменится.';
        const firstHot = checkRes.alerts[0];
        const hotButtons = firstHot
          ? firstHot.status === 'free'
            ? buildGemButtons(firstHot.entry.username)
            : [
                [
                  {
                    text: `🟣 Открыть @${firstHot.entry.username} на Fragment`,
                    url: `https://fragment.com/username/${firstHot.entry.username}`,
                  },
                ],
              ]
          : [[{ text: '🎯 Список слежки', callbackData: 'cmd:watchlist' }]];
        await sendWithOptionalEffect(
          chatId,
          formatRichMessageHtml(
            `🎯 Проверка снайпера завершена\n━━━━━━━━━━\n${lines.join('\n')}${alertNote}`,
          ),
          hotButtons,
          checkRes.alerts.length > 0,
        );
      }
    } else if (action.type === 'create_crypto_invoice') {
      const created = await createCryptoInvoiceForUser(
        opts.telegramId,
        action.tariff,
      );
      if (created.record.payUrl) {
        const txt = [
          `💎 Оплата через @CryptoBot`,
          '━━━━━━━━━━',
          `Тариф: ${action.tariff.name} (${action.tariff.durationDays} дн.)`,
          `К оплате: ${created.record.amountUsdt} USDT (TON / USDT в @CryptoBot)`,
          '',
          'Нажмите «Оплатить», затем вернитесь и нажмите «Проверить оплату».',
        ].join('\n');
        await sendWithOptionalEffect(
          chatId,
          formatRichMessageHtml(txt),
          [
            [{ text: `💎 Оплатить ${created.record.amountUsdt} USDT`, url: created.record.payUrl }],
            [{ text: '🔄 Проверить оплату', callbackData: `ccheck:${created.record.invoiceId}` }],
          ],
          false,
        );
      } else {
        await sendWithOptionalEffect(chatId, action.fallbackHtml, undefined, false);
      }
    } else if (action.type === 'check_crypto_invoice') {
      const verified = await verifyAndFulfillCryptoInvoice(action.invoiceId);
      if (verified.ok && verified.actions && verified.actions.length > 0) {
        await executeTelegramActions(chatId, verified.actions, opts);
      } else if (verified.ok && verified.alreadyPaid) {
        await sendWithOptionalEffect(
          chatId,
          formatRichMessageHtml('✅ Этот счёт уже оплачен, подписка активна!'),
          [[{ text: '🔎 Найти юзы', callbackData: 'cmd:find' }]],
          false,
        );
      } else {
        await sendWithOptionalEffect(
          chatId,
          formatRichMessageHtml(
            '⏳ Оплата по счёту ещё не поступила. Оплатите в @CryptoBot и нажмите «Проверить оплату» через 10 секунд.',
          ),
          verified.record?.payUrl
            ? [
                [{ text: '💎 Открыть счёт @CryptoBot', url: verified.record.payUrl }],
                [{ text: '🔄 Проверить ещё раз', callbackData: `ccheck:${action.invoiceId}` }],
              ]
            : undefined,
          false,
        );
      }
    } else if (action.type === 'ai_chat_reply') {
      await callTelegramApi('sendChatAction', {
        chat_id: chatId,
        action: 'typing',
      });
      const aiOutcome = await generateAiChatReply({
        text: action.userText,
        botName: store.settings.botName,
        username: action.username,
        minTon: store.settings.minTon,
        freeCount: store.checks.filter((c) => c.status === 'free' && !c.skipped).length,
      });
      await sendWithOptionalEffect(
        chatId,
        formatRichMessageHtml(aiOutcome.reply),
        undefined,
        false,
      );
    }
  }
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id?: number;
    chat: { id: number | string; type?: string };
    from?: { id: number; username?: string; first_name?: string; language_code?: string };
    text?: string;
    reply_to_message?: {
      from?: { is_bot?: boolean; username?: string };
    };
    successful_payment?: { invoice_payload: string };
  };
  callback_query?: {
    id: string;
    from: { id: number; username?: string; first_name?: string; language_code?: string };
    data?: string;
    message?: {
      message_id?: number;
      chat: { id: number | string; type?: string };
    };
  };
  pre_checkout_query?: {
    id: string;
  };
}

async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  if (typeof update.update_id === 'number' && isDuplicateUpdate(update.update_id)) {
    return;
  }

  if (update.pre_checkout_query) {
    await callTelegramApi('answerPreCheckoutQuery', {
      pre_checkout_query_id: update.pre_checkout_query.id,
      ok: true,
    });
    return;
  }

  if (update.message?.successful_payment && update.message.from) {
    const payload = update.message.successful_payment.invoice_payload || '';
    const parts = payload.split(':');
    const tariffId = parts[1] || '';
    const result = processSuccessfulPayment(
      store,
      String(update.message.from.id),
      tariffId,
    );
    store = result.store;
    saveStore(store);
    await executeTelegramActions(update.message.chat.id, result.actions, {
      telegramId: String(update.message.from.id),
      isPrivateChat: update.message.chat.type === 'private',
    });
    return;
  }

  if (update.callback_query) {
    const cbData = update.callback_query.data || '';
    const answerText = cbData.startsWith('save:')
      ? 'Сохраняю…'
      : cbData.startsWith('skip:')
        ? 'Пропущен'
        : undefined;
    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: update.callback_query.id,
      ...(answerText ? { text: answerText } : {}),
    });
    const chat = update.callback_query.message?.chat;
    if (!chat) return;
    const from = update.callback_query.from;
    const publicMiniApp = resolvePublicMiniAppUrl();
    const result = processBotInput(store, {
      telegramId: String(from.id),
      username: from.username || `user_${from.id}`,
      firstName: from.first_name || 'Пользователь',
      languageCode: from.language_code,
      callbackData: cbData,
      adminIds: ADMIN_IDS,
      miniAppUrl: publicMiniApp || undefined,
      botUsername: tgStatus.botUsername || undefined,
      autoPromoteFirstRealUser: ADMIN_IDS.length === 0,
    });
    store = result.store;
    saveStore(store);
    await executeTelegramActions(chat.id, result.actions, {
      telegramId: String(from.id),
      sourceMessageId: update.callback_query.message?.message_id,
      isPrivateChat: chat.type === 'private',
    });
    return;
  }

  if (update.message?.text && update.message.from) {
    const from = update.message.from;
    let rawText = update.message.text.trim();
    const chatType = update.message.chat.type || 'private';
    const isGroup = chatType === 'group' || chatType === 'supergroup';

    if (isGroup && !rawText.startsWith('/')) {
      if (store.settings.aiChatEnabled === false || store.settings.aiReplyInGroups === false) {
        return;
      }
      const botMention = tgStatus.botUsername
        ? `@${tgStatus.botUsername.toLowerCase()}`
        : '';
      const low = rawText.toLowerCase();
      const repliedToBot = Boolean(update.message.reply_to_message?.from?.is_bot);
      const mentionedBot = botMention ? low.includes(botMention) : false;
      const prefixed = low.startsWith('?') || low.startsWith('бот ') || low.startsWith('ии ');
      if (!repliedToBot && !mentionedBot && !prefixed) {
        return;
      }
      if (mentionedBot && tgStatus.botUsername) {
        rawText = rawText
          .replace(new RegExp(`@${tgStatus.botUsername}`, 'ig'), '')
          .trim();
      }
    }

    const publicMiniApp = resolvePublicMiniAppUrl();
    const result = processBotInput(store, {
      telegramId: String(from.id),
      username: from.username || `user_${from.id}`,
      firstName: from.first_name || 'Пользователь',
      languageCode: from.language_code,
      text: rawText,
      adminIds: ADMIN_IDS,
      miniAppUrl: publicMiniApp || undefined,
      botUsername: tgStatus.botUsername || undefined,
      autoPromoteFirstRealUser: ADMIN_IDS.length === 0,
    });
    store = result.store;
    saveStore(store);
    await executeTelegramActions(update.message.chat.id, result.actions, {
      telegramId: String(from.id),
      isPrivateChat: chatType === 'private',
    });
  }
}

let pollingOffset = 0;
let pollingActive = false;
let lastAutoSearchAt = 0;
let autoSearchLock = false;
let lastWatchlistTickAt = 0;
let watchlistLock = false;

async function runBackgroundWatchlistTick(): Promise<void> {
  if (!BOT_TOKEN || watchlistLock) return;
  if ((store.watchlist ?? []).length === 0) return;
  if (Date.now() - lastWatchlistTickAt < 3 * 60_000) return;
  watchlistLock = true;
  lastWatchlistTickAt = Date.now();
  try {
    await runWatchlistChecks({
      minIntervalMs: 10 * 60_000,
      notifyTelegram: true,
      maxItems: 5,
    });
  } catch (err) {
    console.error('Background watchlist check failed:', err);
  } finally {
    watchlistLock = false;
  }
}

async function runRenewalReminderCheck(): Promise<void> {
  if (!BOT_TOKEN) return;
  const dueUsers = findUsersNeedingRenewalReminder(store);
  if (dueUsers.length === 0) return;

  for (const user of dueUsers) {
    const targetUser = store.users.find((u) => u.telegramId === user.telegramId);
    if (!targetUser || !targetUser.subscriptionExpiresAt) continue;
    targetUser.renewalReminderSentForExpiry = targetUser.subscriptionExpiresAt;
    saveStore(store);

    if (isSyntheticSeedId(targetUser.telegramId)) continue;
    const payload = buildRenewalReminderPayload(store, targetUser);
    await sendWithOptionalEffect(
      targetUser.telegramId,
      payload.html,
      payload.buttons,
      false,
    );
  }
}

async function runBackgroundAutoSearchTick(): Promise<void> {
  if (!BOT_TOKEN || !store.settings.autoEnabled || autoSearchLock) return;
  const intervalMs = Math.max(1, store.settings.autoIntervalMinutes) * 60_000;
  if (Date.now() - lastAutoSearchAt < intervalMs) return;

  autoSearchLock = true;
  lastAutoSearchAt = Date.now();
  try {
    const outcome = await runGemSearch({
      minTon: Math.min(store.settings.minTon, 5),
      wordsOnly: false,
      knownUsernames: buildKnownSet(),
      want: 4,
      maxChecks: 12,
      budgetMs: 18_000,
    });
    store = upsertUsernameChecks(store, recordsFromSearch(outcome.allChecked));
    saveStore(store);

    if (outcome.found.length > 0) {
      const notifiedIds = new Set<string>();
      for (const u of store.users) {
        if (u.blocked || !hasActiveSubscription(u)) continue;
        if (isSyntheticSeedId(u.telegramId)) continue;
        const eff = getEffectiveFilter(store.settings, u.personalFilter);
        if (!eff.notifyOnFind) continue;

        const matchingGems = outcome.found.filter((item) =>
          matchesPersonalFilter(item.username, item.ton, item.isWord, eff),
        );
        if (matchingGems.length === 0) continue;

        notifiedIds.add(u.telegramId);
        await sendWithOptionalEffect(
          u.telegramId,
          formatRichMessageHtml('🎯 Автопоиск нашёл юзы по вашему фильтру:'),
          undefined,
          false,
        );
        for (const item of matchingGems) {
          await sendWithOptionalEffect(
            u.telegramId,
            formatRichMessageHtml(formatGemCardText(item)),
            buildGemButtons(item.username),
            true,
          );
        }
      }

      for (const adminId of ADMIN_IDS) {
        if (notifiedIds.has(adminId) || isSyntheticSeedId(adminId)) continue;
        const adminMatches = outcome.found.filter((item) =>
          matchesPersonalFilter(item.username, item.ton, item.isWord, {
            minTon: store.settings.minTon,
            wordsOnly: store.settings.wordsOnly,
          }),
        );
        if (adminMatches.length === 0) continue;
        await sendWithOptionalEffect(
          adminId,
          formatRichMessageHtml('🤖 Фоновый поиск нашёл:'),
          undefined,
          false,
        );
        for (const item of adminMatches) {
          await sendWithOptionalEffect(
            adminId,
            formatRichMessageHtml(formatGemCardText(item)),
            buildGemButtons(item.username),
            true,
          );
        }
      }
    }
  } catch (err) {
    console.error('Background auto search failed:', err);
  } finally {
    autoSearchLock = false;
  }
}

async function startTelegramBotIfConfigured(): Promise<void> {
  if (!BOT_TOKEN) return;
  try {
    const me = await callTelegramApi('getMe', {});
    if (!me.ok || !me.result) {
      tgStatus.lastError = me.description || 'Не удалось проверить токен бота';
      return;
    }
    tgStatus.botUsername =
      typeof me.result.username === 'string' ? me.result.username : null;
    tgStatus.lastError = null;

    await callTelegramApi('setMyCommands', {
      commands: [
        { command: 'find', description: 'Найти дорогие юзы (5–8 букв)' },
        { command: 'check', description: 'Проверить один юз (5–8 букв)' },
        { command: 'ask', description: 'Спросить ИИ в чате' },
        { command: 'watch', description: 'Снайпер занятого юза' },
        { command: 'watchlist', description: 'Мои отслеживаемые юзы' },
        { command: 'export', description: 'Скачать пачку в .txt' },
        { command: 'filters', description: 'Длина, умные маски и фильтры' },
        { command: 'ref', description: 'Рефералка (+3 дня за друга)' },
        { command: 'save', description: 'Сохранить юз' },
        { command: 'saved', description: 'Сохранённые юзы' },
        { command: 'app', description: 'Открыть Mini App' },
        { command: 'buy', description: 'Подписка (Stars / CryptoBot)' },
        { command: 'activate', description: 'Активировать ключ доступа' },
        { command: 'profile', description: 'Статус вашей подписки' },
        { command: 'settings', description: 'Общие настройки поиска' },
        { command: 'stats', description: 'Статистика базы' },
        { command: 'auto', description: 'Включить фоновый поиск' },
        { command: 'stop', description: 'Выключить фоновый поиск' },
        { command: 'help', description: 'Список команд' },
      ],
    });

    if (!resolvePublicMiniAppUrl()) {
      const candidate = deriveSharedCandidateUrl();
      if (candidate) {
        const probe = await isPublicHealthReachable(candidate);
        if (probe.reachable) {
          detectedPublicMiniAppUrl = candidate;
        }
      }
    }

    await syncTelegramMenuButton();

    const webhookInfo = await callTelegramApi('getWebhookInfo', {});
    const existingWebhookUrl =
      webhookInfo.ok &&
      webhookInfo.result &&
      typeof webhookInfo.result.url === 'string'
        ? webhookInfo.result.url
        : '';

    if (existingWebhookUrl) {
      tgStatus.mode = 'webhook';
    } else {
      tgStatus.mode = 'polling';
      pollingActive = true;
      void pollLoop();
    }

    setInterval(() => {
      void runBackgroundAutoSearchTick();
      void runBackgroundWatchlistTick();
      void runRenewalReminderCheck();
    }, 30_000);
  } catch (err) {
    tgStatus.lastError =
      err instanceof Error ? err.message : 'Ошибка подключения к Telegram API';
  }
}

async function pollLoop(): Promise<void> {
  while (pollingActive) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/getUpdates`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            offset: pollingOffset,
            timeout: 20,
            allowed_updates: [
              'message',
              'callback_query',
              'pre_checkout_query',
            ],
          }),
        },
      );
      const data = (await res.json()) as {
        ok: boolean;
        result?: TelegramUpdate[];
        description?: string;
      };
      if (!data.ok) {
        tgStatus.lastError = data.description || 'Ошибка polling';
        await new Promise((r) => setTimeout(r, 4000));
        continue;
      }
      tgStatus.lastError = null;
      for (const upd of data.result || []) {
        pollingOffset = upd.update_id + 1;
        await handleTelegramUpdate(upd);
      }
    } catch (err) {
      tgStatus.lastError =
        err instanceof Error ? err.message : 'Сетевая ошибка polling';
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

async function createServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
        return;
      }
      next(err);
    },
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      botUsername: tgStatus.botUsername,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      uptimeSec: Math.floor(process.uptime()),
    });
  });

  app.get('/api/bot/state', (req, res) => {
    if (!resolvePublicMiniAppUrl()) {
      const host = (req.get('x-forwarded-host') || req.get('host') || '').trim();
      const proto = (req.get('x-forwarded-proto') || req.protocol || '').toLowerCase();
      if (
        host &&
        proto === 'https' &&
        !host.includes('ais-dev-') &&
        !host.includes('localhost') &&
        !host.includes('127.0.0.1')
      ) {
        const runtimeCandidate = normalizeMiniAppUrl(`https://${host}/miniapp`);
        if (isPublicHttpsUrl(runtimeCandidate)) {
          detectedPublicMiniAppUrl = runtimeCandidate;
          void syncTelegramMenuButton();
        }
      }
    }
    tgStatus.suggestedMiniAppUrl = deriveSharedCandidateUrl() || undefined;
    res.json({ store, status: tgStatus });
  });

  app.post('/api/bot/settings', async (req, res) => {
    const body = req.body as Partial<BotStoreData['settings']>;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Некорректные настройки' });
      return;
    }
    if (typeof body.miniAppUrl === 'string' && !isSafeHttpUrl(body.miniAppUrl)) {
      res.status(400).json({ error: 'Mini App URL должен начинаться с https:// или http://' });
      return;
    }
    if (
      body.minTon !== undefined &&
      (typeof body.minTon !== 'number' || !Number.isFinite(body.minTon) || body.minTon < 1 || body.minTon > 10000)
    ) {
      res.status(400).json({ error: 'Минимальная оценка TON должна быть от 1 до 10000' });
      return;
    }
    store = {
      ...store,
      settings: {
        ...store.settings,
        ...(typeof body.botName === 'string' && body.botName.trim()
          ? { botName: body.botName.trim().slice(0, 80) }
          : {}),
        ...(typeof body.paywallEnabled === 'boolean'
          ? { paywallEnabled: body.paywallEnabled }
          : {}),
        ...(typeof body.freeTrialSearches === 'number' &&
        Number.isFinite(body.freeTrialSearches)
          ? { freeTrialSearches: clampInt(body.freeTrialSearches, 0, 1000, store.settings.freeTrialSearches) }
          : {}),
        ...(typeof body.autoTrialHours === 'number' &&
        Number.isFinite(body.autoTrialHours)
          ? { autoTrialHours: clampInt(body.autoTrialHours, 0, 8760, store.settings.autoTrialHours ?? 0) }
          : {}),
        ...(typeof body.simulatedSearchDelayMs === 'number' &&
        Number.isFinite(body.simulatedSearchDelayMs)
          ? {
              simulatedSearchDelayMs: clampInt(
                body.simulatedSearchDelayMs,
                200,
                20000,
                store.settings.simulatedSearchDelayMs,
              ),
            }
          : {}),
        ...(typeof body.minTon === 'number' && Number.isFinite(body.minTon)
          ? { minTon: clampInt(body.minTon, 1, 10000, store.settings.minTon) }
          : {}),
        ...(typeof body.wordsOnly === 'boolean'
          ? { wordsOnly: body.wordsOnly }
          : {}),
        ...(typeof body.autoEnabled === 'boolean'
          ? { autoEnabled: body.autoEnabled }
          : {}),
        ...(typeof body.autoIntervalMinutes === 'number' &&
        [1, 5, 10, 30, 60].includes(body.autoIntervalMinutes)
          ? { autoIntervalMinutes: body.autoIntervalMinutes }
          : {}),
        ...(typeof body.aiChatEnabled === 'boolean'
          ? { aiChatEnabled: body.aiChatEnabled }
          : {}),
        ...(typeof body.aiReplyInGroups === 'boolean'
          ? { aiReplyInGroups: body.aiReplyInGroups }
          : {}),
        ...(typeof body.miniAppUrl === 'string'
          ? {
              miniAppUrl: body.miniAppUrl.trim()
                ? normalizeMiniAppUrl(body.miniAppUrl).slice(0, 300)
                : '',
            }
          : {}),
        texts: {
          ...store.settings.texts,
          ...(body.texts && typeof body.texts === 'object'
            ? {
                welcome:
                  typeof body.texts.welcome === 'string' &&
                  body.texts.welcome.trim()
                    ? body.texts.welcome.trim().slice(0, 4000)
                    : store.settings.texts.welcome,
                searching:
                  typeof body.texts.searching === 'string' &&
                  body.texts.searching.trim()
                    ? body.texts.searching.trim().slice(0, 500)
                    : store.settings.texts.searching,
                notFound:
                  typeof body.texts.notFound === 'string' &&
                  body.texts.notFound.trim()
                    ? body.texts.notFound.trim().slice(0, 1000)
                    : store.settings.texts.notFound,
                foundHeader:
                  typeof body.texts.foundHeader === 'string' &&
                  body.texts.foundHeader.trim()
                    ? body.texts.foundHeader.trim().slice(0, 500)
                    : store.settings.texts.foundHeader,
                paywall:
                  typeof body.texts.paywall === 'string' &&
                  body.texts.paywall.trim()
                    ? body.texts.paywall.trim().slice(0, 2000)
                    : store.settings.texts.paywall,
                help:
                  typeof body.texts.help === 'string' && body.texts.help.trim()
                    ? body.texts.help.trim().slice(0, 4000)
                    : store.settings.texts.help,
                activated:
                  typeof body.texts.activated === 'string' &&
                  body.texts.activated.trim()
                    ? body.texts.activated.trim().slice(0, 1000)
                    : store.settings.texts.activated,
              }
            : {}),
        },
      },
    };
    saveStore(store);
    await syncTelegramMenuButton();
    res.json({ store, status: tgStatus });
  });

  app.post('/api/bot/miniapp/probe', async (req, res) => {
    const body = (req.body || {}) as { candidateUrl?: string };
    let candidate = typeof body.candidateUrl === 'string' ? body.candidateUrl.trim() : '';

    if (candidate && !isSafeHttpUrl(candidate)) {
      res.status(400).json({ error: 'Mini App URL должен начинаться с https://' });
      return;
    }

    if (!candidate) {
      const host = (req.get('x-forwarded-host') || req.get('host') || '').trim();
      const proto = (req.get('x-forwarded-proto') || req.protocol || '').toLowerCase();
      if (
        host &&
        proto === 'https' &&
        !host.includes('ais-dev-') &&
        !host.includes('localhost') &&
        !host.includes('127.0.0.1')
      ) {
        candidate = `https://${host}/miniapp`;
      } else {
        candidate = deriveSharedCandidateUrl();
      }
    }

    if (!candidate) {
      res.json({
        ok: true,
        reachable: false,
        miniAppUrl: '',
        reason: 'Нет публичного HTTPS-кандидата. Введите URL вашего деплоя вручную.',
        store,
        status: tgStatus,
      });
      return;
    }

    const normalized = normalizeMiniAppUrl(candidate);
    if (!isPublicHttpsUrl(normalized)) {
      res.json({
        ok: true,
        reachable: false,
        miniAppUrl: normalized || candidate,
        reason:
          'Приватный dev-адрес (ais-dev) или HTTP не подходит для Telegram. Используйте опубликованный ais-pre URL или домен Render / Koyeb.',
        store,
        status: tgStatus,
      });
      return;
    }

    const probe = await isPublicHealthReachable(normalized);
    if (probe.reachable) {
      detectedPublicMiniAppUrl = normalized;
      store = {
        ...store,
        settings: {
          ...store.settings,
          miniAppUrl: normalized,
        },
      };
      saveStore(store);
      await syncTelegramMenuButton();
      res.json({
        ok: true,
        reachable: true,
        miniAppUrl: normalized,
        store,
        status: tgStatus,
      });
      return;
    }

    res.json({
      ok: true,
      reachable: false,
      miniAppUrl: normalized,
      reason: probe.reason,
      store,
      status: tgStatus,
    });
  });

  app.post('/api/pack/add', (req, res) => {
    const body = req.body as {
      username?: string;
      category?: string;
      note?: string;
      estimateTon?: number | null;
    };
    const cleaned = normalizeQuery(body.username || '');
    if (!cleaned || !isValidUsername(cleaned)) {
      res.status(400).json({ error: 'Укажите корректный username (5–32 лат. символа)' });
      return;
    }
    if (store.pack.some((p) => p.username === cleaned)) {
      res.status(400).json({ error: `Юз @${cleaned} уже есть в пачке` });
      return;
    }
    const safeEstimate =
      typeof body.estimateTon === 'number' && Number.isFinite(body.estimateTon) && body.estimateTon > 0
        ? clampNumber(body.estimateTon, 1, 1_000_000, 1)
        : null;
    const entry: PackEntry = {
      id: `pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      username: cleaned,
      displayValue: `@${cleaned}`,
      category: (body.category || '').trim().slice(0, 64) || 'Основная пачка',
      note: (body.note || '').trim().slice(0, 240) || 'Добавлено вручную',
      estimateTon: safeEstimate,
      link: `https://t.me/${cleaned}`,
      createdAt: new Date().toISOString(),
    };
    store = { ...store, pack: [entry, ...store.pack] };
    saveStore(store);
    res.json({ store, entry });
  });

  app.post('/api/pack/import', (req, res) => {
    const body = req.body as { rawText?: string; defaultCategory?: string };
    if (!body.rawText || !body.rawText.trim()) {
      res.status(400).json({ error: 'Вставьте хотя бы одну строку для импорта' });
      return;
    }
    if (body.rawText.length > 512_000) {
      res.status(400).json({ error: 'Файл импорта слишком большой (лимит 500 КБ)' });
      return;
    }
    const parsed = parseBulkPackLines(
      body.rawText,
      body.defaultCategory?.trim().slice(0, 64) || 'Импорт пачки',
    );
    if (parsed.length === 0) {
      res.status(400).json({ error: 'Не найдено корректных юзов для импорта' });
      return;
    }
    const existingSet = new Set(store.pack.map((p) => p.username));
    const uniqueNew = parsed.filter((p) => !existingSet.has(p.username)).slice(0, 5000);
    store = { ...store, pack: [...uniqueNew, ...store.pack] };
    saveStore(store);
    res.json({
      store,
      addedCount: uniqueNew.length,
      skippedDuplicates: parsed.length - uniqueNew.length,
    });
  });

  app.delete('/api/pack/:id', (req, res) => {
    store = {
      ...store,
      pack: store.pack.filter((p) => p.id !== req.params.id),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/checks/:username/skip', (req, res) => {
    const clean = normalizeQuery(req.params.username);
    store = {
      ...store,
      checks: store.checks.map((c) =>
        c.username === clean ? { ...c, skipped: true } : c,
      ),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/checks/:username/lock', (req, res) => {
    const clean = normalizeQuery(req.params.username);
    store = markUsernameLocked(
      store,
      clean,
      'Ограничен Telegram (отмечен вручную в панели)',
    );
    saveStore(store);
    res.json({ store });
  });

  app.delete('/api/saved/:username', (req, res) => {
    const clean = normalizeQuery(req.params.username);
    store = {
      ...store,
      saved: store.saved.filter((s) => s.username !== clean),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/tariffs', (req, res) => {
    const body = req.body as Partial<TariffPlan>;
    if (
      !body.name?.trim() ||
      typeof body.durationDays !== 'number' ||
      !Number.isFinite(body.durationDays) ||
      body.durationDays < 1 ||
      body.durationDays > 36500 ||
      typeof body.starsPrice !== 'number' ||
      !Number.isFinite(body.starsPrice) ||
      body.starsPrice < 1 ||
      body.starsPrice > 1_000_000
    ) {
      res.status(400).json({ error: 'Заполните корректные название, срок (1–36500 дн.) и цену Stars' });
      return;
    }
    const id = body.id || `plan_${Date.now()}`;
    const safeDays = clampInt(body.durationDays, 1, 36500, 7);
    const safeStars = clampInt(body.starsPrice, 1, 1_000_000, 25);
    const nextPlan: TariffPlan = {
      id,
      name: body.name.trim().slice(0, 80),
      audience: body.audience?.trim().slice(0, 140) || 'Стандартный доступ',
      durationDays: safeDays,
      starsPrice: safeStars,
      rubPrice:
        typeof body.rubPrice === 'number' && Number.isFinite(body.rubPrice) && body.rubPrice > 0
          ? clampInt(body.rubPrice, 1, 10_000_000, safeStars * 2)
          : safeStars * 2,
      usdtPrice:
        typeof body.usdtPrice === 'number' && Number.isFinite(body.usdtPrice) && body.usdtPrice > 0
          ? Number(clampNumber(body.usdtPrice, 0.01, 100_000, 0.5).toFixed(2))
          : Math.max(0.5, Number((safeStars / 50).toFixed(2))),
      maxSearchesPerDay:
        typeof body.maxSearchesPerDay === 'number' &&
        Number.isFinite(body.maxSearchesPerDay) &&
        body.maxSearchesPerDay > 0
          ? clampInt(body.maxSearchesPerDay, 1, 10_000, 100)
          : null,
      active: body.active ?? true,
    };
    const exists = store.tariffs.some((t) => t.id === id);
    const tariffs = exists
      ? store.tariffs.map((t) => (t.id === id ? nextPlan : t))
      : [...store.tariffs, nextPlan];
    store = { ...store, tariffs };
    saveStore(store);
    res.json({ store });
  });

  app.delete('/api/tariffs/:id', (req, res) => {
    store = {
      ...store,
      tariffs: store.tariffs.filter((t) => t.id !== req.params.id),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/keys/generate', (req, res) => {
    const body = req.body as {
      tariffId?: string;
      durationDays?: number;
      tariffName?: string;
      maxUses?: number;
      customCode?: string;
    };
    const tariff = body.tariffId && body.tariffId !== 'custom'
      ? store.tariffs.find((t) => t.id === body.tariffId)
      : undefined;

    let resolvedTariffId = 'custom';
    let resolvedName = '';
    let resolvedDays = 30;

    if (tariff) {
      resolvedTariffId = tariff.id;
      resolvedName = tariff.name;
      resolvedDays = tariff.durationDays;
    } else if (
      typeof body.durationDays === 'number' &&
      Number.isFinite(body.durationDays) &&
      body.durationDays >= 1
    ) {
      resolvedDays = clampInt(body.durationDays, 1, 36500, 30);
      resolvedName =
        body.tariffName?.trim().slice(0, 80) ||
        (resolvedDays >= 3650
          ? 'Безлимит (навсегда)'
          : `Ключ · ${resolvedDays} дн.`);
    } else {
      res.status(400).json({ error: 'Выберите тариф или укажите срок (1–36500 дн.)' });
      return;
    }

    const maxUses = clampInt(body.maxUses, 1, 10_000, 1);
    let code: string;
    if (body.customCode && body.customCode.trim()) {
      const cleanedCode = sanitizeAccessKeyCode(body.customCode);
      if (!cleanedCode) {
        res.status(400).json({ error: 'Код ключа: 3–40 символов (A-Z, 0-9, -, _)' });
        return;
      }
      code = cleanedCode;
    } else {
      code = `PACK-${resolvedDays}D-${Math.random()
        .toString(36)
        .slice(2, 7)
        .toUpperCase()}`;
    }

    if (store.keys.some((k) => k.code.toUpperCase() === code)) {
      res.status(400).json({ error: 'Ключ с таким кодом уже существует' });
      return;
    }

    const key: AccessKey = {
      id: `key_${Date.now()}`,
      code,
      tariffId: resolvedTariffId,
      tariffName: resolvedName,
      durationDays: resolvedDays,
      maxUses,
      usedCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
      redeemedBy: [],
    };
    store = { ...store, keys: [key, ...store.keys] };
    saveStore(store);
    res.json({ store, key });
  });

  app.post('/api/keys/:id/toggle', (req, res) => {
    store = {
      ...store,
      keys: store.keys.map((k) =>
        k.id === req.params.id ? { ...k, active: !k.active } : k,
      ),
    };
    saveStore(store);
    res.json({ store });
  });

  app.delete('/api/keys/:id', (req, res) => {
    store = {
      ...store,
      keys: store.keys.filter((k) => k.id !== req.params.id),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/users/:telegramId/grant', (req, res) => {
    const body = req.body as { days?: number; planName?: string };
    const days = clampInt(body.days, 1, 36500, 7);
    const granted = grantSubscription(
      store,
      req.params.telegramId,
      body.planName?.trim().slice(0, 80) || `Ручной доступ (${days} дн.)`,
      days,
    );
    store = granted.store;
    saveStore(store);
    void notifyGrantedUser(granted.user);
    res.json({ store });
  });

  app.post('/api/users/:telegramId/revoke', (req, res) => {
    store = {
      ...store,
      users: store.users.map((u) =>
        u.telegramId === req.params.telegramId
          ? { ...u, subscriptionExpiresAt: null, activePlanName: null }
          : u,
      ),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/users/:telegramId/role', (req, res) => {
    const body = req.body as { role?: 'user' | 'admin'; blocked?: boolean };
    if (body.role !== undefined && body.role !== 'user' && body.role !== 'admin') {
      res.status(400).json({ error: 'Некорректная роль пользователя' });
      return;
    }
    store = {
      ...store,
      users: store.users.map((u) =>
        u.telegramId === req.params.telegramId
          ? {
              ...u,
              ...(body.role ? { role: body.role } : {}),
              ...(typeof body.blocked === 'boolean'
                ? { blocked: body.blocked }
                : {}),
            }
          : u,
      ),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/users/grant-free', (req, res) => {
    const body = req.body as { target?: string; days?: number; planName?: string };
    const days = clampInt(body.days, 1, 36500, 30);
    const outcome = grantFreeAccessByTarget(
      store,
      body.target || '',
      days,
      new Date(),
      body.planName?.trim().slice(0, 80),
    );
    if (outcome.error || !outcome.user) {
      res.status(400).json({ error: outcome.error || 'Не удалось выдать доступ' });
      return;
    }
    store = outcome.store;
    saveStore(store);
    void notifyGrantedUser(outcome.user);
    res.json({ store, user: outcome.user });
  });

  app.post('/api/simulator/message', async (req, res) => {
    const body = req.body as {
      telegramId?: string;
      username?: string;
      firstName?: string;
      text?: string;
      callbackData?: string;
      simulatePaymentTariffId?: string;
    };
    const telegramId = body.telegramId || '100200302';
    if (body.simulatePaymentTariffId) {
      const paid = processSuccessfulPayment(
        store,
        telegramId,
        body.simulatePaymentTariffId,
      );
      store = paid.store;
      saveStore(store);
      res.json({ store, actions: paid.actions });
      return;
    }

    if (body.callbackData?.startsWith('simcpay:')) {
      const invoiceId = body.callbackData.slice('simcpay:'.length).trim();
      const fulfilled = await verifyAndFulfillCryptoInvoice(invoiceId, {
        forceSimulatedPaid: true,
      });
      if (fulfilled.ok && fulfilled.actions && fulfilled.actions.length > 0) {
        res.json({ store, actions: fulfilled.actions });
      } else {
        const msg = fulfilled.alreadyPaid
          ? '✅ Этот счёт @CryptoBot уже был оплачен ранее.'
          : '⚠️ Не удалось подтвердить тестовый счёт.';
        res.json({
          store,
          actions: [
            {
              type: 'send_message',
              text: msg,
              html: formatRichMessageHtml(msg),
              parseMode: 'HTML',
            },
          ],
        });
      }
      return;
    }

    const result = processBotInput(store, {
      telegramId,
      username: body.username || 'guest_user',
      firstName: body.firstName || 'Пользователь',
      text: body.text,
      callbackData: body.callbackData,
      adminIds: ADMIN_IDS,
      miniAppUrl: '/?miniapp=1',
      botUsername: tgStatus.botUsername || 'Rareusersfindbot',
    });
    store = result.store;

    // Resolve server-side actions synchronously for simulator
    const resolvedActions: BotAction[] = [];
    for (const action of result.actions) {
      if (action.type === 'save_username') {
        const saved = saveUsernameRecord(store, {
          username: action.username,
          telegramId,
        });
        store = saved.store;
        const msg = saved.alreadySaved
          ? `✅ @${saved.record.username} уже сохранён: ${saved.record.link}`
          : `✅ @${saved.record.username} сохранён в подборку: ${saved.record.link} 🎉`;
        resolvedActions.push({
          type: action.editMessage ? 'edit_message' : 'send_message',
          text: msg,
          html: formatRichMessageHtml(msg),
          parseMode: 'HTML',
        });
      } else if (action.type === 'watch_check_now') {
        const checkRes = await runWatchlistChecks({
          ownerTelegramId: telegramId,
          onlyUsername: action.username,
          notifyTelegram: false,
        });
        const lines =
          checkRes.details.length > 0
            ? checkRes.details.map(
                (d) => `• @${d.username} — ${watchStatusLabelRu(d.status)}`,
              )
            : ['• Нет отслеживаемых юзов'];
        const msg = `🎯 Снайпер проверил:\n━━━━━━━━━━\n${lines.join('\n')}`;
        resolvedActions.push({
          type: 'send_message',
          text: msg,
          html: formatRichMessageHtml(msg),
          parseMode: 'HTML',
          buttons: [[{ text: '🎯 Список слежки', callbackData: 'cmd:watchlist' }]],
        });
      } else if (action.type === 'create_crypto_invoice') {
        const created = await createCryptoInvoiceForUser(
          telegramId,
          action.tariff,
        );
        const msgLines = [
          '💎 Счёт @CryptoBot сформирован',
          '━━━━━━━━━━',
          `Тариф: ${action.tariff.name} (${action.tariff.durationDays} дн.)`,
          `Сумма: ${created.record.amountUsdt} USDT (TON / USDT)`,
          created.record.payUrl
            ? 'Перейдите по ссылке и нажмите «Проверить оплату».'
            : 'Режим предпросмотра (CRYPTOBOT_API_TOKEN не задан): нажмите «Тест: оплатить USDT» ниже.',
        ];
        const msg = msgLines.join('\n');
        const buttons: BotInlineButton[][] = created.record.payUrl
          ? [
              [{ text: `💎 Оплатить ${created.record.amountUsdt} USDT`, url: created.record.payUrl }],
              [{ text: '🔄 Проверить оплату', callbackData: `ccheck:${created.record.invoiceId}` }],
            ]
          : [
              [
                {
                  text: `💎 (Тест) Оплатить ${created.record.amountUsdt} USDT`,
                  callbackData: `simcpay:${created.record.invoiceId}`,
                },
              ],
            ];
        resolvedActions.push({
          type: 'send_message',
          text: msg,
          html: formatRichMessageHtml(msg),
          parseMode: 'HTML',
          buttons,
        });
      } else if (action.type === 'check_crypto_invoice') {
        const verified = await verifyAndFulfillCryptoInvoice(action.invoiceId);
        if (verified.ok && verified.actions) {
          resolvedActions.push(...verified.actions);
        } else {
          const msg = verified.alreadyPaid
            ? '✅ Этот счёт уже оплачен!'
            : '⏳ Счёт ещё не оплачен в @CryptoBot.';
          resolvedActions.push({
            type: 'send_message',
            text: msg,
            html: formatRichMessageHtml(msg),
            parseMode: 'HTML',
          });
        }
      } else if (action.type === 'ai_chat_reply') {
        const aiOutcome = await generateAiChatReply({
          text: action.userText,
          botName: store.settings.botName,
          username: action.username,
          minTon: store.settings.minTon,
          freeCount: store.checks.filter((c) => c.status === 'free' && !c.skipped).length,
        });
        resolvedActions.push({
          type: 'send_message',
          text: aiOutcome.reply,
          html: formatRichMessageHtml(aiOutcome.reply),
          parseMode: 'HTML',
        });
      } else {
        resolvedActions.push(action);
      }
    }

    saveStore(store);
    res.json({ store, actions: resolvedActions });
  });

  app.post('/api/broadcast', async (req, res) => {
    const body = req.body as {
      message?: string;
      audience?: BroadcastAudience;
      includeFindButton?: boolean;
      includeBuyButton?: boolean;
    };
    const msg = (body.message || '').trim();
    if (!msg) {
      res.status(400).json({ error: 'Введите текст рассылки' });
      return;
    }
    const audience: BroadcastAudience =
      body.audience === 'subscribed' || body.audience === 'unsubscribed'
        ? body.audience
        : 'all';

    const targets = selectBroadcastTargets(store, audience);
    const buttons: BotInlineButton[][] = [];
    if (body.includeFindButton !== false) {
      buttons.push([{ text: '🔎 Искать юзы', callbackData: 'cmd:find' }]);
    }
    if (body.includeBuyButton) {
      buttons.push([{ text: '💳 Продлить подписку', callbackData: 'cmd:buy' }]);
    }
    const text = `📢 Новости бота\n━━━━━━━━━━\n${msg}`;
    const html = formatRichMessageHtml(text);

    let sentCount = 0;
    let skippedDemoCount = 0;
    for (const u of targets) {
      if (isSyntheticSeedId(u.telegramId) || !BOT_TOKEN) {
        skippedDemoCount += 1;
        continue;
      }
      const sent = await sendWithOptionalEffect(
        u.telegramId,
        html,
        buttons.length > 0 ? buttons : undefined,
        false,
      );
      if (sent.ok) sentCount += 1;
    }

    res.json({
      ok: true,
      targetCount: targets.length,
      sentCount,
      skippedDemoCount,
    });
  });

  // Live Fragment + t.me execution endpoint for simulator /find and /check
  app.post('/api/simulator/live-find', async (req, res) => {
    const body = req.body as {
      minTon?: number;
      wordsOnly?: boolean;
      pattern?: UsernamePattern;
      lengthMode?: UsernameLengthMode;
      prefix?: string;
      mask?: string;
    };
    try {
      const outcome = await runGemSearch({
        minTon: body.minTon ?? store.settings.minTon,
        wordsOnly: body.wordsOnly ?? store.settings.wordsOnly,
        pattern: body.pattern,
        lengthMode: body.lengthMode,
        prefix: body.prefix,
        mask: body.mask,
        knownUsernames: buildKnownSet(),
        want: 5,
        maxChecks: 10,
        budgetMs: 8000,
        pauseMs: 120,
      });
      store = upsertUsernameChecks(store, recordsFromSearch(outcome.allChecked));
      saveStore(store);

      const cards: GemCardPayload[] = outcome.found.map((item) => {
        const cardText = formatGemCardText(item);
        return {
          username: item.username,
          ton: item.ton,
          isWord: item.isWord,
          confirmed: item.confirmed,
          note: item.note,
          text: cardText,
          html: formatRichMessageHtml(cardText),
          buttons: buildGemButtons(item.username),
        };
      });

      res.json({
        store,
        checked: outcome.checked,
        warning: outcome.warning,
        cards,
      });
    } catch {
      res.status(500).json({ error: 'Ошибка live-проверки Fragment/t.me' });
    }
  });

  app.post('/api/simulator/live-check', async (req, res) => {
    const body = req.body as { username?: string };
    const clean = normalizeQuery(body.username || '');
    if (!clean || !isValidUsername(clean)) {
      res.status(400).json({ error: 'Укажите корректный username (5–8 латинских букв)' });
      return;
    }
    try {
      const previouslyLocked = store.checks.find(
        (c) => c.username === clean && c.status === 'locked',
      );
      const result = previouslyLocked
        ? {
            username: clean,
            ton: previouslyLocked.estimateTon,
            isWord: previouslyLocked.isWord,
            status: 'locked' as const,
            confirmed: true,
            note: previouslyLocked.note,
          }
        : await checkSingleUsername(clean);
      if (!previouslyLocked) {
        store = upsertUsernameChecks(store, recordsFromSearch([result]));
        saveStore(store);
      }
      const text = formatGemCardText(result);
      res.json({
        store,
        text,
        html: formatRichMessageHtml(text),
        buttons:
          result.status === 'free'
            ? buildGemButtons(result.username)
            : result.status === 'taken' || result.status === 'fragment'
              ? buildWatchButton(result.username)
              : undefined,
      });
    } catch {
      res.json({
        store,
        text: `Не удалось проверить @${clean} на Fragment/t.me (проверьте сеть).`,
        html: formatRichMessageHtml(
          `Не удалось проверить @${clean} на Fragment/t.me (проверьте сеть).`,
        ),
      });
    }
  });

  // --- Telegram Mini App (WebApp) endpoints ---
  function resolveMiniAppUser(req: express.Request): {
    user: (typeof store.users)[number];
    verifiedTelegram: boolean;
  } | null {
    const rawInitData = (
      req.header('x-telegram-init-data') ||
      (typeof req.query.initData === 'string' ? req.query.initData : '') ||
      ''
    ).trim();

    if (rawInitData) {
      const verified = verifyTelegramInitData(rawInitData, BOT_TOKEN);
      if (!verified.ok) {
        return null;
      }
      const tgUser = verified.user;
      const tgId = tgUser.id;
      let existing = store.users.find((u) => u.telegramId === tgId);
      const hasRealAdmin = store.users.some(
        (u) => !SYNTHETIC_DEMO_IDS.has(u.telegramId) && u.role === 'admin',
      );
      if (!existing) {
        const isAdminRole =
          ADMIN_IDS.includes(tgId) || (ADMIN_IDS.length === 0 && !hasRealAdmin);
        const autoHours =
          !isAdminRole &&
          typeof store.settings.autoTrialHours === 'number' &&
          store.settings.autoTrialHours > 0
            ? store.settings.autoTrialHours
            : 0;
        const trialExpiry =
          autoHours > 0
            ? new Date(Date.now() + autoHours * 3_600_000).toISOString()
            : null;
        existing = {
          telegramId: tgId,
          username: tgUser.username || `user_${tgId}`,
          firstName: tgUser.firstName || 'Пользователь',
          role: isAdminRole ? 'admin' : 'user',
          subscriptionExpiresAt: trialExpiry,
          activePlanName:
            autoHours > 0 ? `Авто-триал (${autoHours} ч.)` : null,
          freeSearchesLeft:
            autoHours > 0 ? 0 : store.settings.freeTrialSearches,
          trialClaimed:
            autoHours > 0 || store.settings.freeTrialSearches > 0,
          totalSearches: 0,
          starsSpent: 0,
          joinedAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
          blocked: false,
        };
        store = { ...store, users: [existing, ...store.users] };
        saveStore(store);
      } else {
        existing.lastActiveAt = new Date().toISOString();
      }
      if (existing.blocked) {
        return null;
      }
      return { user: existing, verifiedTelegram: Boolean(BOT_TOKEN) };
    }

    // Preview / browser testing mode ONLY allows synthetic demo personas (never real user/admin accounts)
    const requestedPreviewId = (
      req.header('x-preview-user-id') ||
      (typeof req.query.userId === 'string' ? req.query.userId : '') ||
      ''
    ).trim();

    if (requestedPreviewId && !SYNTHETIC_DEMO_IDS.has(requestedPreviewId)) {
      return null;
    }

    const demoUsers = store.users.filter((u) => SYNTHETIC_DEMO_IDS.has(u.telegramId));
    const fallbackDemo = demoUsers[1] || demoUsers[0] || store.users[0];
    const found = requestedPreviewId
      ? demoUsers.find((u) => u.telegramId === requestedPreviewId) || fallbackDemo
      : fallbackDemo;
    return found ? { user: found, verifiedTelegram: false } : null;
  }

  function buildMiniAppStatePayload(
    user: (typeof store.users)[number],
    verifiedTelegram: boolean,
  ) {
    const activeTariffs = store.tariffs.filter((t) => t.active);
    const fallbackTariffs =
      activeTariffs.length > 0 ? activeTariffs : store.tariffs;
    const activeTariff = fallbackTariffs[0] || null;
    const activeSub = hasActiveSubscription(user);
    const isAdmin = user.role === 'admin';
    const personalFilter = ensurePersonalFilter(user);
    const effectiveFilter = getEffectiveFilter(store.settings, personalFilter);
    const historyMap = store.fragmentPriceHistory ?? {};
    const fragmentTracker = Object.entries(historyMap)
      .map(([uname, history]) => {
        const sorted = [...history].sort((a, b) =>
          a.recordedAt.localeCompare(b.recordedAt),
        );
        const latest = sorted[sorted.length - 1];
        const first = sorted[0];
        const minTon =
          sorted.length > 0
            ? Math.min(...sorted.map((p) => p.priceTon))
            : null;
        const dropPercent =
          first && latest && latest.priceTon < first.priceTon
            ? Math.round(((first.priceTon - latest.priceTon) / first.priceTon) * 100)
            : 0;
        return {
          username: uname,
          currentPriceTon: latest?.priceTon ?? null,
          previousPriceTon: first?.priceTon ?? null,
          minPriceTon: minTon,
          dropPercent,
          status: latest?.status ?? 'fragment',
          history: sorted,
          similarHandles: findSimilarTrackedHandles(store, uname),
        };
      })
      .sort((a, b) => b.dropPercent - a.dropPercent || (a.currentPriceTon ?? 0) - (b.currentPriceTon ?? 0))
      .slice(0, 16);

    const userSearches = (store.logs || []).filter(l => l.telegramId === user.telegramId);
    const userInvoices = (store.cryptoInvoices || []).filter(i => i.telegramId === user.telegramId);
    const transactions = [
      ...userSearches.slice(0, 10).map(l => ({
        id: l.id,
        title: `Поиск: ${l.query}`,
        amount: `${l.foundCount} гем.`,
        date: l.timestamp.slice(0, 10),
        status: 'success' as const,
      })),
      ...userInvoices.map(i => ({
        id: i.invoiceId,
        title: `Счёт @CryptoBot`,
        amount: `${i.amountUsdt} USDT`,
        date: i.createdAt.slice(0, 10),
        status: (i.status === 'paid' ? 'success' : 'pending') as 'success' | 'pending' | 'failed',
      })),
    ];
    const xp = (user.totalSearches || 0) * 20 + (user.referralCount || 0) * 100 + (user.starsSpent > 0 ? 500 : 100);
    const level = Math.floor(xp / 300) + 1;
    const achievements = [
      { id: 'ach_1', title: 'Novice Hunter', description: 'Run your first gem search', unlocked: (user.totalSearches || 0) > 0 },
      { id: 'ach_2', title: 'PRO Subscriber', description: 'Activate a weekly or monthly subscription', unlocked: activeSub },
      { id: 'ach_3', title: 'Referral Master', description: 'Invite at least one friend', unlocked: (user.referralCount || 0) > 0 },
    ];

    const leaderboard = store.users
      .map((u) => {
        const uXp = (u.totalSearches || 0) * 20 + (u.referralCount || 0) * 100 + (u.starsSpent > 0 ? 500 : 100);
        const uLevel = Math.floor(uXp / 300) + 1;
        return {
          telegramId: u.telegramId,
          username: u.username,
          firstName: u.firstName,
          xp: uXp,
          level: uLevel,
          searches: u.totalSearches || 0,
        };
      })
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 15);

    return {
      botName: store.settings.botName,
      botUsername: tgStatus.botUsername || 'Rareusersfindbot',
      verifiedTelegram,
      user: {
        telegramId: user.telegramId,
        username: user.username,
        firstName: user.firstName,
        role: user.role,
        lang: user.lang || detectBotLanguage(),
        activeSubscription: activeSub,
        remainingDays: getRemainingDays(user),
        subscriptionExpiresAt: user.subscriptionExpiresAt,
        activePlanName: user.activePlanName,
        freeSearchesLeft: user.freeSearchesLeft,
        totalSearches: user.totalSearches,
        xp,
        level,
        achievements,
      },
      transactions,
      leaderboard,
      personalFilter,
      effectiveFilter,
      watchlist: (store.watchlist ?? []).filter(
        (w) => w.ownerTelegramId === user.telegramId,
      ),
      fragmentTracker,
      fragmentAlerts: (store.fragmentAlerts ?? []).slice(0, 10),
      referral: {
        link: buildReferralLink(
          user.telegramId,
          tgStatus.botUsername || 'Rareusersfindbot',
        ),
        count: user.referralCount || 0,
        daysEarned: user.referralDaysEarned || 0,
        bonusDays: 3,
      },
      previewUsers: verifiedTelegram
        ? []
        : store.users
            .filter((u) => SYNTHETIC_DEMO_IDS.has(u.telegramId))
            .map((u) => ({
              telegramId: u.telegramId,
              username: u.username,
              role: u.role,
              activeSubscription: hasActiveSubscription(u),
            })),
      adminUsers: isAdmin
        ? store.users.slice(0, 50).map((u) => ({
            telegramId: u.telegramId,
            username: u.username,
            role: u.role,
            activeSubscription: hasActiveSubscription(u),
            remainingDays: getRemainingDays(u),
            activePlanName: u.activePlanName,
          }))
        : [],
      settings: {
        minTon: store.settings.minTon,
        wordsOnly: store.settings.wordsOnly,
        paywallEnabled: store.settings.paywallEnabled,
        autoTrialHours: store.settings.autoTrialHours ?? 0,
        freeTrialSearches: store.settings.freeTrialSearches,
      },
      tariff: activeTariff,
      tariffs: fallbackTariffs,
      freeGems: store.checks
        .filter((c) => c.status === 'free' && !c.skipped)
        .slice(0, 30),
      saved: store.saved,
    };
  }

  app.get('/api/miniapp/state', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    res.json(buildMiniAppStatePayload(resolved.user, resolved.verifiedTelegram));
  });

  app.post('/api/miniapp/filters', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const body = req.body as Partial<PersonalFilterConfig> & { reset?: boolean };
    const { user, verifiedTelegram } = resolved;
    if (body.lang === 'ru' || body.lang === 'en') {
      user.lang = body.lang;
    }
    if (body.reset) {
      user.personalFilter = { ...DEFAULT_PERSONAL_FILTER, lang: user.lang };
    } else {
      const current = ensurePersonalFilter(user);
      const nextPattern: UsernamePattern =
        body.pattern &&
        ['any', 'palindrome', 'cvcvc', 'rare_free', 'doubles'].includes(
          body.pattern,
        )
          ? body.pattern
          : current.pattern;
      const nextLengthMode: UsernameLengthMode =
        body.lengthMode && ['any', '5', '6', '7_8'].includes(body.lengthMode)
          ? body.lengthMode
          : current.lengthMode || 'any';
      user.personalFilter = {
        minTon:
          body.minTon === null
            ? null
            : typeof body.minTon === 'number' && Number.isFinite(body.minTon) && body.minTon >= 1
              ? clampInt(body.minTon, 1, 10000, current.minTon ?? store.settings.minTon)
              : current.minTon,
        wordsOnly:
          body.wordsOnly === null
            ? null
            : typeof body.wordsOnly === 'boolean'
              ? body.wordsOnly
              : current.wordsOnly,
        pattern: nextPattern,
        lengthMode: nextLengthMode,
        prefix:
          typeof body.prefix === 'string'
            ? normalizeFilterPrefix(body.prefix)
            : current.prefix,
        mask:
          typeof body.mask === 'string'
            ? normalizeFilterMask(body.mask)
            : current.mask || '',
        notifyOnFind:
          typeof body.notifyOnFind === 'boolean'
            ? body.notifyOnFind
            : current.notifyOnFind,
        lang:
          body.lang === 'ru' || body.lang === 'en'
            ? body.lang
            : current.lang ?? user.lang,
      };
    }
    saveStore(store);
    res.json({
      ok: true,
      state: buildMiniAppStatePayload(user, verifiedTelegram),
    });
  });

  app.post('/api/miniapp/find', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const { user, verifiedTelegram } = resolved;
    const isSub = hasActiveSubscription(user);
    if (
      store.settings.paywallEnabled &&
      !isSub &&
      user.freeSearchesLeft <= 0
    ) {
      res.status(403).json({
        error: 'Нужна активная подписка (от 25 ⭐ / нед) или ключ от владельца',
      });
      return;
    }
    try {
      const eff = getEffectiveFilter(store.settings, user.personalFilter);
      const outcome = await runGemSearch({
        minTon: eff.minTon,
        wordsOnly: eff.wordsOnly,
        pattern: eff.pattern,
        lengthMode: eff.lengthMode,
        prefix: eff.prefix,
        mask: eff.mask,
        knownUsernames: buildKnownSet(),
        want: 5,
        maxChecks: 10,
        budgetMs: 8000,
        pauseMs: 120,
      });
      store = upsertUsernameChecks(store, recordsFromSearch(outcome.allChecked));
      const usedTrial = store.settings.paywallEnabled && !isSub;
      if (usedTrial && user.freeSearchesLeft > 0) {
        user.freeSearchesLeft = Math.max(0, user.freeSearchesLeft - 1);
      }
      user.totalSearches += 1;
      store.logs.unshift({
        id: `log_${Date.now()}`,
        telegramId: user.telegramId,
        username: user.username,
        query:
          eff.mask || eff.prefix || eff.pattern !== 'any' || eff.lengthMode !== 'any'
            ? `Mini App /find (${eff.lengthMode}:${eff.pattern}${eff.mask ? `:${eff.mask}` : eff.prefix ? `:${eff.prefix}` : ''})`
            : 'Mini App /find',
        foundCount: outcome.found.length,
        accessType:
          user.role === 'admin'
            ? 'admin'
            : usedTrial
              ? 'free_trial'
              : 'paid',
        timestamp: new Date().toISOString(),
      });
      store.logs = store.logs.slice(0, 100);
      saveStore(store);

      res.json({
        state: buildMiniAppStatePayload(user, verifiedTelegram),
        checked: outcome.checked,
        warning: outcome.warning,
        found: outcome.found,
      });
    } catch {
      res.status(500).json({ error: 'Ошибка проверки Fragment/t.me' });
    }
  });

  app.post('/api/miniapp/check', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const { user, verifiedTelegram } = resolved;
    const clean = normalizeUsername(
      (req.body as { username?: string })?.username || '',
    );
    if (!isValidUsername(clean)) {
      res
        .status(400)
        .json({ error: 'Укажите от 5 до 8 латинских букв без цифр (напр. belto или aurora)' });
      return;
    }
    const isSub = hasActiveSubscription(user);
    if (
      store.settings.paywallEnabled &&
      !isSub &&
      user.freeSearchesLeft <= 0
    ) {
      res.status(403).json({ error: 'Нужна активная подписка (от 25 ⭐ / нед)' });
      return;
    }
    try {
      const previouslyLocked = store.checks.find(
        (c) => c.username === clean && c.status === 'locked',
      );
      const result = previouslyLocked
        ? {
            username: clean,
            ton: previouslyLocked.estimateTon,
            isWord: previouslyLocked.isWord,
            status: 'locked' as const,
            confirmed: true,
            note: previouslyLocked.note,
          }
        : await checkSingleUsername(clean);
      if (!previouslyLocked) {
        store = upsertUsernameChecks(store, recordsFromSearch([result]));
      }
      if (store.settings.paywallEnabled && !isSub && user.freeSearchesLeft > 0) {
        user.freeSearchesLeft = Math.max(0, user.freeSearchesLeft - 1);
      }
      user.totalSearches += 1;
      saveStore(store);
      res.json({
        state: buildMiniAppStatePayload(user, verifiedTelegram),
        result,
      });
    } catch {
      res.status(502).json({ error: 'Не удалось проверить Fragment/t.me' });
    }
  });

  app.post('/api/miniapp/save', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const clean = normalizeUsername(
      (req.body as { username?: string })?.username || '',
    );
    if (!isValidUsername(clean)) {
      res.status(400).json({ error: 'Некорректный юзернейм' });
      return;
    }
    const saved = saveUsernameRecord(store, {
      username: clean,
      telegramId: resolved.user.telegramId,
    });
    store = saved.store;
    saveStore(store);
    res.json({
      state: buildMiniAppStatePayload(
        resolved.user,
        resolved.verifiedTelegram,
      ),
      alreadySaved: saved.alreadySaved,
    });
  });

  app.post('/api/miniapp/skip', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const clean = normalizeUsername(
      (req.body as { username?: string })?.username || '',
    );
    store = {
      ...store,
      checks: store.checks.map((c) =>
        c.username === clean ? { ...c, skipped: true } : c,
      ),
    };
    saveStore(store);
    res.json({
      state: buildMiniAppStatePayload(
        resolved.user,
        resolved.verifiedTelegram,
      ),
    });
  });

  app.post('/api/miniapp/lock', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const clean = normalizeUsername(
      (req.body as { username?: string })?.username || '',
    );
    if (!isValidUsername(clean)) {
      res.status(400).json({ error: 'Некорректный юзернейм' });
      return;
    }
    store = markUsernameLocked(
      store,
      clean,
      'Ограничен Telegram (отмечен в Mini App)',
    );
    saveStore(store);
    res.json({
      state: buildMiniAppStatePayload(
        resolved.user,
        resolved.verifiedTelegram,
      ),
    });
  });

  app.post('/api/miniapp/activate', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const rawCode = (req.body as { code?: string })?.code || '';
    const cleanedCode = sanitizeAccessKeyCode(rawCode);
    if (!cleanedCode) {
      res.status(400).json({ error: 'Ключ должен содержать от 3 до 40 символов (A-Z, 0-9, -, _)' });
      return;
    }
    const result = processBotInput(store, {
      telegramId: resolved.user.telegramId,
      username: resolved.user.username,
      firstName: resolved.user.firstName,
      text: `/activate ${cleanedCode}`,
      adminIds: ADMIN_IDS,
    });
    store = result.store;
    saveStore(store);
    const updatedUser =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    const msg =
      result.actions[0]?.type === 'send_message'
        ? result.actions[0].text
        : 'Готово';
    const activated = hasActiveSubscription(updatedUser);
    res.json({
      ok: activated,
      message: msg,
      state: buildMiniAppStatePayload(updatedUser, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/invoice', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const body = req.body as { tariffId?: string; simulatePreview?: boolean };
    const tariff =
      (body.tariffId
        ? store.tariffs.find((t) => t.id === body.tariffId && t.active)
        : undefined) ||
      store.tariffs.find((t) => t.active) ||
      store.tariffs[0];
    if (!tariff) {
      res.status(400).json({ error: 'Активный тариф не найден' });
      return;
    }
    if (BOT_TOKEN) {
      const linkRes = await callTelegramApi('createInvoiceLink', {
        title: tariff.name,
        description: tariff.audience,
        payload: `tariff:${tariff.id}:${resolved.user.telegramId}`,
        currency: 'XTR',
        prices: [{ label: tariff.name, amount: tariff.starsPrice }],
      });
      if (linkRes.ok && typeof linkRes.result === 'string') {
        res.json({ invoiceLink: linkRes.result, tariff });
        return;
      }
      if (
        linkRes.ok &&
        linkRes.result &&
        typeof (linkRes.result as unknown) === 'string'
      ) {
        res.json({ invoiceLink: linkRes.result, tariff });
        return;
      }
    }

    // Preview mode outside Telegram: allow simulated payment if requested
    if (body?.simulatePreview) {
      const paid = processSuccessfulPayment(
        store,
        resolved.user.telegramId,
        tariff.id,
      );
      store = paid.store;
      saveStore(store);
      const updatedUser =
        store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
        resolved.user;
      res.json({
        previewPaid: true,
        tariff,
        state: buildMiniAppStatePayload(updatedUser, resolved.verifiedTelegram),
      });
      return;
    }

    res.json({ previewMode: true, tariff });
  });

  app.post('/api/miniapp/admin/grant', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    if (resolved.user.role !== 'admin') {
      res.status(403).json({ error: 'Доступно только администратору' });
      return;
    }
    const body = req.body as {
      target?: string;
      days?: number;
      planName?: string;
    };
    const days = clampInt(body.days, 1, 36500, 7);
    const outcome = grantFreeAccessByTarget(
      store,
      body.target || '',
      days,
      new Date(),
      body.planName?.trim().slice(0, 80),
    );
    if (outcome.error || !outcome.user) {
      res.status(400).json({ error: outcome.error || 'Не удалось выдать подписку' });
      return;
    }
    store = outcome.store;
    saveStore(store);
    void notifyGrantedUser(outcome.user);
    const refreshedAdmin =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    res.json({
      ok: true,
      message: `Подписка «${outcome.user.activePlanName}» выдана @${outcome.user.username}`,
      state: buildMiniAppStatePayload(refreshedAdmin, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/admin/revoke', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    if (resolved.user.role !== 'admin') {
      res.status(403).json({ error: 'Доступно только администратору' });
      return;
    }
    const telegramId = ((req.body as { telegramId?: string })?.telegramId || '').trim();
    if (!telegramId) {
      res.status(400).json({ error: 'Укажите Telegram ID' });
      return;
    }
    store = {
      ...store,
      users: store.users.map((u) =>
        u.telegramId === telegramId
          ? { ...u, subscriptionExpiresAt: null, activePlanName: null }
          : u,
      ),
    };
    saveStore(store);
    const refreshedAdmin =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    res.json({
      ok: true,
      state: buildMiniAppStatePayload(refreshedAdmin, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/admin/genkey', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    if (resolved.user.role !== 'admin') {
      res.status(403).json({ error: 'Доступно только администратору' });
      return;
    }
    const body = req.body as {
      durationDays?: number;
      maxUses?: number;
      tariffName?: string;
    };
    const days = clampInt(body.durationDays, 1, 36500, 7);
    const maxUses = clampInt(body.maxUses, 1, 10_000, 1);
    const code = `PACK-${days}D-${Math.random()
      .toString(36)
      .slice(2, 7)
      .toUpperCase()}`;
    const key: AccessKey = {
      id: `key_${Date.now()}`,
      code,
      tariffId: 'custom',
      tariffName:
        body.tariffName?.trim().slice(0, 80) ||
        (days >= 3650 ? 'Безлимит (навсегда)' : `Ключ · ${days} дн.`),
      durationDays: days,
      maxUses,
      usedCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
      redeemedBy: [],
    };
    store = { ...store, keys: [key, ...store.keys] };
    saveStore(store);
    res.json({
      ok: true,
      key,
      message: `Создан ключ: ${code}`,
      state: buildMiniAppStatePayload(resolved.user, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/admin/broadcast', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    if (resolved.user.role !== 'admin') {
      res.status(403).json({ error: 'Доступно только администратору' });
      return;
    }
    const body = req.body as {
      message?: string;
      audience?: BroadcastAudience;
    };
    const msg = (body.message || '').trim();
    if (!msg) {
      res.status(400).json({ error: 'Введите текст рассылки' });
      return;
    }
    const audience: BroadcastAudience =
      body.audience === 'subscribed' || body.audience === 'unsubscribed'
        ? body.audience
        : 'all';
    const targets = selectBroadcastTargets(store, audience);
    const html = formatRichMessageHtml(`📢 Новости бота\n━━━━━━━━━━\n${msg}`);
    let sentCount = 0;
    for (const u of targets) {
      if (isSyntheticSeedId(u.telegramId) || !BOT_TOKEN) continue;
      const sent = await sendWithOptionalEffect(
        u.telegramId,
        html,
        [[{ text: '🔎 Искать юзы', callbackData: 'cmd:find' }]],
        false,
      );
      if (sent.ok) sentCount += 1;
    }
    res.json({
      ok: true,
      targetCount: targets.length,
      sentCount,
      message: `Рассылка охватом ${targets.length} польз. (отправлено в Telegram: ${sentCount})`,
    });
  });

  app.post('/api/miniapp/watch', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const raw = (req.body as { username?: string })?.username || '';
    const added = addWatchlistEntry(store, resolved.user.telegramId, raw);
    if (added.error || !added.entry) {
      res.status(400).json({ error: added.error || 'Некорректный юз' });
      return;
    }
    store = added.store;
    saveStore(store);
    try {
      await runWatchlistChecks({
        ownerTelegramId: resolved.user.telegramId,
        onlyUsername: added.entry.username,
        notifyTelegram: false,
      });
    } catch {
      // ignore transient network issue
    }
    const refreshedUser =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    res.json({
      ok: true,
      alreadyExists: Boolean(added.alreadyExists),
      state: buildMiniAppStatePayload(refreshedUser, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/unwatch', (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const raw = (req.body as { username?: string })?.username || '';
    const resRemove = removeWatchlistEntry(store, resolved.user.telegramId, raw);
    store = resRemove.store;
    saveStore(store);
    res.json({
      ok: true,
      removed: resRemove.removed,
      state: buildMiniAppStatePayload(resolved.user, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/watch/check', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const checkRes = await runWatchlistChecks({
      ownerTelegramId: resolved.user.telegramId,
      notifyTelegram: false,
      maxItems: 10,
    });
    const refreshedUser =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    res.json({
      ok: true,
      checkedCount: checkRes.checkedCount,
      alertsCount: checkRes.alerts.length,
      state: buildMiniAppStatePayload(refreshedUser, resolved.verifiedTelegram),
    });
  });

  app.post('/api/miniapp/crypto-invoice', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const body = req.body as { tariffId?: string; simulatePaid?: boolean };
    const tariff =
      (body.tariffId
        ? store.tariffs.find((t) => t.id === body.tariffId && t.active)
        : undefined) ||
      store.tariffs.find((t) => t.active) ||
      store.tariffs[0];
    if (!tariff) {
      res.status(400).json({ error: 'Активный тариф не найден' });
      return;
    }
    const created = await createCryptoInvoiceForUser(
      resolved.user.telegramId,
      tariff,
    );
    if (created.error) {
      res.status(502).json({ error: created.error });
      return;
    }
    if (created.record.isSimulated && body.simulatePaid) {
      await verifyAndFulfillCryptoInvoice(created.record.invoiceId, {
        forceSimulatedPaid: true,
      });
      const updatedUser =
        store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
        resolved.user;
      res.json({
        ok: true,
        paid: true,
        previewMode: true,
        invoice: created.record,
        tariff,
        state: buildMiniAppStatePayload(updatedUser, resolved.verifiedTelegram),
      });
      return;
    }
    res.json({
      ok: true,
      paid: false,
      previewMode: Boolean(created.record.isSimulated),
      invoice: created.record,
      tariff,
    });
  });

  app.post('/api/miniapp/crypto-check', async (req, res) => {
    const resolved = resolveMiniAppUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Неверная подпись Telegram WebApp' });
      return;
    }
    const body = req.body as { invoiceId?: string; forceSimulatedPaid?: boolean };
    if (!body.invoiceId || !String(body.invoiceId).trim()) {
      res.status(400).json({ error: 'Не указан ID счёта' });
      return;
    }
    const verified = await verifyAndFulfillCryptoInvoice(String(body.invoiceId).trim(), {
      forceSimulatedPaid: Boolean(body.forceSimulatedPaid),
      expectedTelegramId: resolved.user.telegramId,
    });
    if (verified.status === 'forbidden') {
      res.status(403).json({ error: 'Счёт принадлежит другому пользователю' });
      return;
    }
    const updatedUser =
      store.users.find((u) => u.telegramId === resolved.user.telegramId) ||
      resolved.user;
    res.json({
      ok: verified.ok,
      status: verified.status,
      state: buildMiniAppStatePayload(updatedUser, resolved.verifiedTelegram),
    });
  });

  app.get('/api/export/pack', (_req, res) => {
    const packFile = buildExportPackContent(store);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${packFile.filename}"`,
    );
    res.send(packFile.content);
  });

  app.post('/api/watchlist', async (req, res) => {
    const body = req.body as { username?: string; ownerTelegramId?: string };
    const ownerId =
      body.ownerTelegramId?.trim() ||
      ADMIN_IDS[0] ||
      store.users[0]?.telegramId ||
      '100200300';
    const added = addWatchlistEntry(store, ownerId, body.username || '');
    if (added.error || !added.entry) {
      res.status(400).json({ error: added.error || 'Некорректный юзернейм' });
      return;
    }
    store = added.store;
    saveStore(store);
    try {
      await runWatchlistChecks({
        ownerTelegramId: ownerId,
        onlyUsername: added.entry.username,
        notifyTelegram: false,
      });
    } catch {
      // ignore network error
    }
    res.json({ store, entry: added.entry });
  });

  app.delete('/api/watchlist/:username', (req, res) => {
    const clean = normalizeQuery(req.params.username);
    store = {
      ...store,
      watchlist: (store.watchlist ?? []).filter((w) => w.username !== clean),
    };
    saveStore(store);
    res.json({ store });
  });

  app.post('/api/watchlist/check', async (_req, res) => {
    const checkRes = await runWatchlistChecks({
      notifyTelegram: true,
      maxItems: 10,
    });
    res.json({
      store,
      checkedCount: checkRes.checkedCount,
      alertsCount: checkRes.alerts.length,
    });
  });

  app.post('/api/cryptobot/webhook', async (req, res) => {
    if (CRYPTOBOT_TOKEN) {
      const signature = req.header('crypto-pay-api-signature') || '';
      const rawBody =
        (req as express.Request & { rawBody?: Buffer }).rawBody ||
        Buffer.from(JSON.stringify(req.body || {}));
      if (!verifyCryptoBotSignature(rawBody, signature, CRYPTOBOT_TOKEN)) {
        res.status(401).json({ error: 'Invalid CryptoBot signature' });
        return;
      }
    }
    const payload = req.body as {
      update_type?: string;
      payload?: { invoice_id?: number | string; status?: string };
    };
    if (
      payload?.update_type === 'invoice_paid' &&
      payload.payload?.invoice_id
    ) {
      const invoiceId = String(payload.payload.invoice_id);
      const fulfilled = await verifyAndFulfillCryptoInvoice(invoiceId);
      if (fulfilled.ok && fulfilled.record && fulfilled.actions && BOT_TOKEN) {
        if (!isSyntheticSeedId(fulfilled.record.telegramId)) {
          await executeTelegramActions(
            fulfilled.record.telegramId,
            fulfilled.actions,
            {
              telegramId: fulfilled.record.telegramId,
              isPrivateChat: true,
            },
          );
        }
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/bot/export', (_req, res) => {
    const script = generateStandaloneBotScript(store);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="packfind-bot.mjs"');
    res.send(script);
  });

  app.post('/api/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
      const headerSecret = req.header('x-telegram-bot-api-secret-token');
      if (!timingSafeCompareStrings(headerSecret, WEBHOOK_SECRET)) {
        res.status(401).json({ error: 'Unauthorized webhook' });
        return;
      }
    }
    try {
      await handleTelegramUpdate(req.body as TelegramUpdate);
      res.json({ ok: true });
    } catch (err) {
      console.error('Webhook handling error:', err);
      res.status(500).json({ ok: false });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API маршрут не найден' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      console.error('Unhandled express error:', err);
      if (res.headersSent) {
        next(err);
        return;
      }
      if (req.path.startsWith('/api')) {
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
        return;
      }
      res.status(500).send('Internal Server Error');
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await import('vite');
    const viteServer = await vite.createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const listenPort = Number(process.env.PORT) || 3000;
  app.listen(listenPort, '0.0.0.0', () => {
    console.log(`Gem Hunter PayBot listening on http://localhost:${listenPort}`);
    void startTelegramBotIfConfigured();
  });
}

void createServer();
