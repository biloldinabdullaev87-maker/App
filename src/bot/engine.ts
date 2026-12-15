import {
  estimateTon,
  getEffectiveFilter,
  isValidUsername,
  matchesLengthMode,
  matchesMask,
  matchesPattern,
  normalizeFilterMask,
  normalizeFilterPrefix,
  normalizeUsername,
} from './finder/candidates.ts';
import {
  detectBotLanguage,
  getBotLocalizedCopy,
} from './i18n.ts';
import {
  buildGemButtons,
  formatDateRu,
  formatFiltersText,
  formatGemCardText,
  formatPackResultsText,
  formatProfileText,
  formatReferralText,
  formatRichMessageHtml,
  formatTariffsText,
  normalizeQuery,
  patternLabelRu,
  toBoldItalicHtml,
} from './formatter.ts';
import type {
  AccessKey,
  BotAction,
  BotEngineResult,
  BotIncomingInput,
  BotInlineButton,
  BotStoreData,
  BotUser,
  BroadcastAudience,
  GemCardPayload,
  PackEntry,
  PersonalFilterConfig,
  SavedUsernameRecord,
  SearchLog,
  TariffPlan,
  UsernameCheckRecord,
  UsernameLengthMode,
  UsernamePattern,
  WatchlistEntry,
} from './types.ts';

function cloneStore(store: BotStoreData): BotStoreData {
  return JSON.parse(JSON.stringify(store)) as BotStoreData;
}

export function hasActiveSubscription(
  user: BotUser,
  now: Date = new Date(),
): boolean {
  if (user.blocked) return false;
  if (user.role === 'admin') return true;
  if (!user.subscriptionExpiresAt) return false;
  return new Date(user.subscriptionExpiresAt).getTime() > now.getTime();
}

export function getRemainingDays(
  user: BotUser,
  now: Date = new Date(),
): number {
  if (!user.subscriptionExpiresAt) return 0;
  const diff = new Date(user.subscriptionExpiresAt).getTime() - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86_400_000);
}

export const DEFAULT_MINI_APP_URL =
  'https://app-production-b41113bc.up.railway.app/miniapp';
export const DAILY_CHECKS_LIMIT_FREE = 5;
export const DAILY_CHECKS_LIMIT_PAID = 25;

export interface UserDailyLimitInfo {
  used: number;
  remaining: number;
  max: number;
  resetsAt: Date;
  isExceeded: boolean;
  hasSubscription: boolean;
}

export function getUserDailyLimitInfo(
  user: BotUser,
  now: Date = new Date(),
): UserDailyLimitInfo {
  const isSubscribed = hasActiveSubscription(user, now);
  const max = isSubscribed ? DAILY_CHECKS_LIMIT_PAID : DAILY_CHECKS_LIMIT_FREE;

  let resetTime = user.dailyChecksResetAt
    ? new Date(user.dailyChecksResetAt).getTime()
    : 0;
  if (!resetTime || now.getTime() >= resetTime) {
    user.dailyChecksCount = 0;
    user.dailyChecksResetAt = new Date(
      now.getTime() + 24 * 60 * 60 * 1000,
    ).toISOString();
    resetTime = new Date(user.dailyChecksResetAt).getTime();
  }

  const used = user.dailyChecksCount ?? 0;
  const remaining = Math.max(0, max - used);
  const isExceeded = remaining <= 0;

  return {
    used,
    remaining,
    max,
    resetsAt: new Date(resetTime),
    isExceeded,
    hasSubscription: isSubscribed,
  };
}

export function consumeDailyCheck(
  user: BotUser,
  now: Date = new Date(),
): UserDailyLimitInfo {
  const info = getUserDailyLimitInfo(user, now);
  if (!info.isExceeded) {
    user.dailyChecksCount = (user.dailyChecksCount ?? 0) + 1;
    info.used = user.dailyChecksCount;
    info.remaining = Math.max(0, info.max - info.used);
    info.isExceeded = info.remaining <= 0;
  }
  return info;
}

export function normalizeMiniAppUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (
      (parsed.pathname === '' || parsed.pathname === '/') &&
      !parsed.searchParams.has('miniapp')
    ) {
      parsed.pathname = '/miniapp';
    } else if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isPublicHttpsMiniAppUrl(rawUrl?: string | null): boolean {
  const normalized = normalizeMiniAppUrl(rawUrl);
  return normalized.startsWith('https://') && !normalized.includes('://ais-dev-');
}

export function resolveEffectiveMiniAppUrl(
  inputMiniAppUrl?: string,
  storeMiniAppUrl?: string,
): string {
  if (isPublicHttpsMiniAppUrl(inputMiniAppUrl)) {
    return normalizeMiniAppUrl(inputMiniAppUrl);
  }
  if (isPublicHttpsMiniAppUrl(storeMiniAppUrl)) {
    return normalizeMiniAppUrl(storeMiniAppUrl);
  }
  if (isPublicHttpsMiniAppUrl(DEFAULT_MINI_APP_URL)) {
    return normalizeMiniAppUrl(DEFAULT_MINI_APP_URL);
  }
  return '';
}

export function formatMainMenuText(opts: {
  user: BotUser;
  store: BotStoreData;
  now?: Date;
}): string {
  const now = opts.now ?? new Date();
  const limitInfo = getUserDailyLimitInfo(opts.user, now);
  const isSub = limitInfo.hasSubscription;
  const subStatus = isSub
    ? `Активна (${getRemainingDays(opts.user, now)} дн.)`
    : 'Базовый доступ';

  return [
    '💎 **Gem Hunter · Главное меню**',
    '━━━━━━━━━━',
    `• **Пользователь:** @${opts.user.username}`,
    `• **Статус подписки:** ${subStatus}`,
    `• **Лимит оценок ИИ:** ${limitInfo.remaining} из ${limitInfo.max} на сегодня`,
    `• **Сохранено юзов:** ${opts.store.saved.length}`,
    '━━━━━━━━━━',
    'Выберите действие кнопками ниже или отправьте команду/юзернейм прямо в чат:',
  ].join('\n');
}

export function buildMainMenuButtons(
  store: BotStoreData,
  user: BotUser,
  miniAppUrl?: string,
): BotInlineButton[][] {
  const effectiveMiniApp = resolveEffectiveMiniAppUrl(
    miniAppUrl,
    store.settings.miniAppUrl,
  );
  const isEn = user.lang === 'en';

  if (isEn) {
    return [
      [
        { text: '💎 Evaluate handle', callbackData: 'cmd:check_menu' },
        { text: '🔎 Find gems', callbackData: 'cmd:find' },
      ],
      [
        { text: '🎭 Masks & Filters', callbackData: 'cmd:filters' },
        { text: '🎯 Sniper /watch', callbackData: 'cmd:watchlist' },
      ],
      [
        { text: '💳 Subscribe (Stars / USDT)', callbackData: 'cmd:buy' },
        { text: '🤖 AI Assistant', callbackData: 'cmd:ai_info' },
      ],
      ...(effectiveMiniApp
        ? [[{ text: '📱 Open Mini App', webAppUrl: effectiveMiniApp }]]
        : []),
      [
        { text: '👤 Profile', callbackData: 'cmd:profile' },
        { text: '🤝 Invite (+3d)', callbackData: 'cmd:ref' },
      ],
      [
        { text: '📄 Export .txt', callbackData: 'cmd:export' },
        { text: '❓ Help', callbackData: 'cmd:help' },
      ],
      ...(user.role === 'admin'
        ? [[{ text: '👑 Admin Panel', callbackData: 'cmd:admin' }]]
        : []),
    ];
  }

  return [
    [
      { text: '💎 Оценить юзернейм', callbackData: 'cmd:check_menu' },
      { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
    ],
    [
      { text: '🎭 Маски и фильтры', callbackData: 'cmd:filters' },
      { text: '🎯 Снайпер /watch', callbackData: 'cmd:watchlist' },
    ],
    [
      { text: '💳 Подписка (Stars / USDT)', callbackData: 'cmd:buy' },
      { text: '🤖 ИИ-помощник', callbackData: 'cmd:ai_info' },
    ],
    ...(effectiveMiniApp
      ? [[{ text: '📱 Открыть Mini App', webAppUrl: effectiveMiniApp }]]
      : []),
    [
      { text: '👤 Профиль', callbackData: 'cmd:profile' },
      { text: '🤝 Друзья (+3 дн.)', callbackData: 'cmd:ref' },
    ],
    [
      { text: '📄 Экспорт .txt', callbackData: 'cmd:export' },
      { text: '❓ Помощь', callbackData: 'cmd:help' },
    ],
    ...(user.role === 'admin'
      ? [[{ text: '👑 Админ: управление', callbackData: 'cmd:admin' }]]
      : []),
  ];
}

const SEED_USER_IDS = new Set(['100200300', '100200301', '100200302']);

export const DEFAULT_PERSONAL_FILTER: PersonalFilterConfig = {
  minTon: null,
  wordsOnly: null,
  pattern: 'any',
  lengthMode: 'any',
  prefix: '',
  mask: '',
  notifyOnFind: true,
};

export function ensurePersonalFilter(user: BotUser): PersonalFilterConfig {
  return {
    minTon: user.personalFilter?.minTon ?? null,
    wordsOnly: user.personalFilter?.wordsOnly ?? null,
    pattern: user.personalFilter?.pattern ?? 'any',
    lengthMode: user.personalFilter?.lengthMode ?? 'any',
    prefix: normalizeFilterPrefix(user.personalFilter?.prefix || ''),
    mask: normalizeFilterMask(user.personalFilter?.mask || ''),
    notifyOnFind: user.personalFilter?.notifyOnFind ?? true,
    lang: user.personalFilter?.lang ?? user.lang,
  };
}

function upsertUser(
  store: BotStoreData,
  input: BotIncomingInput,
  now: Date,
): { user: BotUser; isNew: boolean; grantedTrialText: string | null } {
  const isAdminFromEnv = input.adminIds?.includes(input.telegramId) ?? false;
  const hasRealAdmin = store.users.some(
    (u) => !SEED_USER_IDS.has(u.telegramId) && u.role === 'admin',
  );
  const shouldAutoPromote =
    Boolean(input.autoPromoteFirstRealUser) &&
    !hasRealAdmin &&
    !SEED_USER_IDS.has(input.telegramId);

  let user = store.users.find((u) => u.telegramId === input.telegramId);
  let isNew = false;
  let grantedTrialText: string | null = null;
  const detectedLang = input.languageCode
    ? detectBotLanguage(input.languageCode)
    : undefined;

  if (!user) {
    isNew = true;
    const userLang = detectedLang ?? 'ru';
    const loc = getBotLocalizedCopy(userLang);
    const role: 'user' | 'admin' =
      isAdminFromEnv || shouldAutoPromote ? 'admin' : 'user';
    const trialHours = store.settings.autoTrialHours ?? 0;
    const trialSearches = store.settings.freeTrialSearches ?? 0;

    let trialExpiry: string | null = null;
    let trialPlanName: string | null = null;
    let freeSearchesLeft = 0;
    let trialClaimed = false;

    if (role !== 'admin') {
      if (trialHours > 0) {
        trialExpiry = new Date(
          now.getTime() + trialHours * 3_600_000,
        ).toISOString();
        trialPlanName =
          userLang === 'en'
            ? `Auto-trial (${trialHours}h)`
            : `Авто-триал (${trialHours} ч)`;
        trialClaimed = true;
        grantedTrialText = loc.trialGrantedHours(trialHours);
      } else if (trialSearches > 0) {
        freeSearchesLeft = trialSearches;
        trialClaimed = true;
        grantedTrialText = loc.trialGrantedSearches(trialSearches);
      }
    }

    user = {
      telegramId: input.telegramId,
      username: input.username || `user_${input.telegramId}`,
      firstName: input.firstName || (userLang === 'en' ? 'User' : 'Пользователь'),
      role,
      lang: userLang,
      subscriptionExpiresAt: trialExpiry,
      activePlanName: trialPlanName,
      freeSearchesLeft,
      trialClaimed,
      totalSearches: 0,
      starsSpent: 0,
      joinedAt: now.toISOString(),
      lastActiveAt: now.toISOString(),
      blocked: false,
      referredBy: null,
      referralRewarded: false,
      referralCount: 0,
      referralDaysEarned: 0,
      personalFilter: { ...DEFAULT_PERSONAL_FILTER, lang: userLang },
      renewalReminderSentForExpiry: null,
    };
    store.users.unshift(user);
  } else {
    user.username = input.username || user.username;
    user.firstName = input.firstName || user.firstName;
    if (!user.lang && detectedLang) {
      user.lang = detectedLang;
    }
    if (isAdminFromEnv || shouldAutoPromote) {
      user.role = 'admin';
    }
    user.lastActiveAt = now.toISOString();
    user.referralCount ??= 0;
    user.referralDaysEarned ??= 0;
    user.referralRewarded ??= false;
    user.referredBy ??= null;
    user.renewalReminderSentForExpiry ??= null;
  }
  return { user, isNew, grantedTrialText };
}

export function getTariffUsdtPrice(tariff: TariffPlan): number {
  if (typeof tariff.usdtPrice === 'number' && tariff.usdtPrice > 0) {
    return tariff.usdtPrice;
  }
  return Math.max(0.2, Math.round((tariff.starsPrice / 50) * 100) / 100);
}

export function buildBuyButtons(tariffs: TariffPlan[]): BotInlineButton[][] {
  const rows = tariffs
    .filter((t) => t.active)
    .map((t) => [
      {
        text: `⭐ ${t.starsPrice} ⭐ (${t.durationDays} дн.)`,
        callbackData: `pay:${t.id}`,
      },
      {
        text: `💎 ${getTariffUsdtPrice(t)} USDT`,
        callbackData: `cpay:${t.id}`,
      },
    ]);
  rows.push([{ text: '◀️ Главное меню', callbackData: 'cmd:menu' }]);
  return rows;
}

function buildSettingsButtons(store: BotStoreData): BotInlineButton[][] {
  const s = store.settings;
  return [
    [
      {
        text: `Мин. TON: 5${s.minTon === 5 ? ' ✓' : ''}`,
        callbackData: 'set:ton:5',
      },
      {
        text: `10${s.minTon === 10 ? ' ✓' : ''}`,
        callbackData: 'set:ton:10',
      },
      {
        text: `20${s.minTon === 20 ? ' ✓' : ''}`,
        callbackData: 'set:ton:20',
      },
      {
        text: `40${s.minTon === 40 ? ' ✓' : ''}`,
        callbackData: 'set:ton:40',
      },
    ],
    [
      {
        text: s.wordsOnly
          ? '📖 Только слова: Вкл'
          : '📖 Только слова: Выкл',
        callbackData: 'set:words',
      },
      {
        text: s.autoEnabled ? '🤖 Автопоиск: Вкл' : '🤖 Автопоиск: Выкл',
        callbackData: 'set:auto',
      },
    ],
    [1, 5, 10, 30, 60].map((m) => ({
      text: `${m} м${s.autoIntervalMinutes === m ? ' ✓' : ''}`,
      callbackData: `set:interval:${m}`,
    })),
  ];
}

function buildPersonalFiltersButtons(
  store: BotStoreData,
  user: BotUser,
): BotInlineButton[][] {
  const pf = ensurePersonalFilter(user);
  const eff = getEffectiveFilter(store.settings, pf);
  return [
    [
      {
        text: `5 TON${pf.minTon === 5 ? ' ✓' : ''}`,
        callbackData: 'flt:ton:5',
      },
      {
        text: `10${pf.minTon === 10 ? ' ✓' : ''}`,
        callbackData: 'flt:ton:10',
      },
      {
        text: `20${pf.minTon === 20 ? ' ✓' : ''}`,
        callbackData: 'flt:ton:20',
      },
      {
        text: `40${pf.minTon === 40 ? ' ✓' : ''}`,
        callbackData: 'flt:ton:40',
      },
    ],
    [
      {
        text: eff.wordsOnly
          ? '📖 Только слова: Вкл ✓'
          : '📖 Только слова: Выкл',
        callbackData: 'flt:words',
      },
      {
        text: pf.notifyOnFind ? '🔔 Пуши: Вкл ✓' : '🔕 Пуши: Выкл',
        callbackData: 'flt:notify',
      },
    ],
    [
      {
        text: `Любая${pf.pattern === 'any' ? ' ✓' : ''}`,
        callbackData: 'flt:pat:any',
      },
      {
        text: `Палиндром${pf.pattern === 'palindrome' ? ' ✓' : ''}`,
        callbackData: 'flt:pat:palindrome',
      },
    ],
    [
      {
        text: `CVCVC${pf.pattern === 'cvcvc' ? ' ✓' : ''}`,
        callbackData: 'flt:pat:cvcvc',
      },
      {
        text: `Двойные${pf.pattern === 'doubles' ? ' ✓' : ''}`,
        callbackData: 'flt:pat:doubles',
      },
      {
        text: `Без редких${pf.pattern === 'rare_free' ? ' ✓' : ''}`,
        callbackData: 'flt:pat:rare_free',
      },
    ],
    [
      {
        text: `5–8 букв${eff.lengthMode === 'any' ? ' ✓' : ''}`,
        callbackData: 'flt:len:any',
      },
      {
        text: `5 б.${eff.lengthMode === '5' ? ' ✓' : ''}`,
        callbackData: 'flt:len:5',
      },
      {
        text: `6 б.${eff.lengthMode === '6' ? ' ✓' : ''}`,
        callbackData: 'flt:len:6',
      },
      {
        text: `7–8 б.${eff.lengthMode === '7_8' ? ' ✓' : ''}`,
        callbackData: 'flt:len:7_8',
      },
    ],
    [
      {
        text: `***io${pf.mask === '***io' ? ' ✓' : ''}`,
        callbackData: 'flt:mask:***io',
      },
      {
        text: `***ex${pf.mask === '***ex' ? ' ✓' : ''}`,
        callbackData: 'flt:mask:***ex',
      },
      {
        text: `***lux${pf.mask === '***lux' ? ' ✓' : ''}`,
        callbackData: 'flt:mask:***lux',
      },
    ],
    [
      { text: '🔎 Искать сейчас', callbackData: 'cmd:find' },
      { text: '♻️ Сбросить всё', callbackData: 'flt:reset' },
    ],
    [{ text: '◀️ Главное меню', callbackData: 'cmd:menu' }],
  ];
}

function formatSettingsText(store: BotStoreData): string {
  const s = store.settings;
  return [
    '⚙️ Общие настройки бота:',
    '━━━━━━━━━━',
    `• Порог оценки: от ${s.minTon} TON`,
    `• Только реальные слова: ${s.wordsOnly ? 'Да' : 'Нет'}`,
    `• Фоновый поиск: ${s.autoEnabled ? `Включён (каждые ${s.autoIntervalMinutes} мин.)` : 'Выключен'}`,
  ].join('\n');
}

function makeMessageAction(
  text: string,
  buttons?: BotInlineButton[][],
): BotAction {
  return {
    type: 'send_message',
    text,
    html: formatRichMessageHtml(text),
    parseMode: 'HTML',
    buttons,
  };
}

function makeEditAction(
  text: string,
  buttons?: BotInlineButton[][],
): BotAction {
  return {
    type: 'edit_message',
    text,
    html: formatRichMessageHtml(text),
    parseMode: 'HTML',
    buttons,
  };
}

export function searchPack(
  pack: PackEntry[],
  rawQuery: string,
  options?: {
    minTon?: number;
    wordsOnly?: boolean;
    pattern?: UsernamePattern;
    lengthMode?: UsernameLengthMode;
    prefix?: string;
    mask?: string;
  },
): PackEntry[] {
  const q = normalizeQuery(rawQuery);
  if (!q) return [];
  const minTon = options?.minTon ?? 0;
  const wordsOnly = options?.wordsOnly ?? false;
  const pattern = options?.pattern ?? 'any';
  const lengthMode = options?.lengthMode ?? 'any';
  const prefix = normalizeFilterPrefix(options?.prefix || '');
  const mask = normalizeFilterMask(options?.mask || '');

  return pack.filter((entry) => {
    const u = normalizeQuery(entry.username);
    const d = normalizeQuery(entry.displayValue);
    const n = entry.note.toLowerCase();
    const c = entry.category.toLowerCase();
    const matchesText =
      u.includes(q) || d.includes(q) || n.includes(q) || c.includes(q);
    if (!matchesText) return false;

    if (wordsOnly && !/^[a-z]+$/i.test(u)) {
      return false;
    }
    if (
      minTon > 0 &&
      typeof entry.estimateTon === 'number' &&
      entry.estimateTon < minTon
    ) {
      return false;
    }
    if (pattern !== 'any' && isValidUsername(u) && !matchesPattern(u, pattern)) {
      return false;
    }
    if (!mask && isValidUsername(u) && !matchesLengthMode(u, lengthMode)) {
      return false;
    }
    if (prefix && !u.startsWith(prefix)) {
      return false;
    }
    if (mask && isValidUsername(u) && !matchesMask(u, mask)) {
      return false;
    }
    return true;
  });
}

export function grantSubscription(
  store: BotStoreData,
  telegramId: string,
  planName: string,
  durationDays: number,
  starsAmount = 0,
  now: Date = new Date(),
): { store: BotStoreData; user: BotUser | null } {
  const next = cloneStore(store);
  const user = next.users.find((u) => u.telegramId === telegramId);
  if (!user) return { store: next, user: null };

  const currentExpiry =
    user.subscriptionExpiresAt &&
    new Date(user.subscriptionExpiresAt).getTime() > now.getTime()
      ? new Date(user.subscriptionExpiresAt).getTime()
      : now.getTime();

  const updatedExpiry = new Date(
    currentExpiry + durationDays * 86_400_000,
  ).toISOString();

  user.subscriptionExpiresAt = updatedExpiry;
  user.activePlanName = planName;
  user.starsSpent += starsAmount;
  user.renewalReminderSentForExpiry = null;
  user.lastActiveAt = now.toISOString();

  return { store: next, user };
}

export function grantFreeAccessByTarget(
  store: BotStoreData,
  rawTarget: string,
  durationDays = 30,
  now: Date = new Date(),
  customPlanName?: string,
): { store: BotStoreData; user: BotUser | null; error?: string } {
  const cleaned = rawTarget.trim();
  if (!cleaned) {
    return {
      store,
      user: null,
      error: 'Укажите @username или числовой Telegram ID.',
    };
  }
  const days = Math.max(1, Math.floor(durationDays) || 30);
  const next = cloneStore(store);
  const isNumericId = /^\d{4,}$/.test(cleaned);
  const handleLower = cleaned.replace(/^@+/, '').toLowerCase();

  let targetUser = next.users.find((u) =>
    isNumericId
      ? u.telegramId === cleaned
      : u.username.toLowerCase() === handleLower,
  );

  if (!targetUser) {
    if (!isNumericId) {
      return {
        store,
        user: null,
        error:
          'Пользователь с таким @username ещё не писал боту. Попросите его нажать /start или укажите его числовой Telegram ID.',
      };
    }
    targetUser = {
      telegramId: cleaned,
      username: `id_${cleaned}`,
      firstName: 'Пользователь',
      role: 'user',
      subscriptionExpiresAt: null,
      activePlanName: null,
      freeSearchesLeft: 0,
      totalSearches: 0,
      starsSpent: 0,
      joinedAt: now.toISOString(),
      lastActiveAt: now.toISOString(),
      blocked: false,
      referredBy: null,
      referralRewarded: false,
      referralCount: 0,
      referralDaysEarned: 0,
      personalFilter: { ...DEFAULT_PERSONAL_FILTER },
      renewalReminderSentForExpiry: null,
    };
    next.users.unshift(targetUser);
  }

  const resolvedPlanName =
    customPlanName?.trim() ||
    (days >= 3650
      ? 'Безлимит (навсегда)'
      : `Бесплатная выдача (${days} дн.)`);

  return grantSubscription(
    next,
    targetUser.telegramId,
    resolvedPlanName,
    days,
    0,
    now,
  );
}

export const REFERRAL_BONUS_DAYS = 3;

export function processSuccessfulPayment(
  store: BotStoreData,
  telegramId: string,
  tariffId: string,
  now: Date = new Date(),
): BotEngineResult {
  const next = cloneStore(store);
  const tariff = next.tariffs.find((t) => t.id === tariffId);
  if (!tariff) {
    return {
      store: next,
      actions: [
        makeMessageAction(
          'Платёж получен, но тариф не найден. Напишите администратору.',
        ),
      ],
    };
  }

  let granted = grantSubscription(
    next,
    telegramId,
    tariff.name,
    tariff.durationDays,
    tariff.starsPrice,
    now,
  );
  const expiryText = granted.user?.subscriptionExpiresAt
    ? formatDateRu(granted.user.subscriptionExpiresAt)
    : 'активна';

  const actions: BotAction[] = [
    makeMessageAction(
      `✅ Оплата прошла успешно!\n━━━━━━━━━━\nТариф: «${tariff.name}»\nДействует до: ${expiryText}\n\nТеперь открыты /find, /check и /filters.`,
    ),
  ];

  // Award +3 bonus days to referrer on first paid subscription
  const buyer = granted.store.users.find((u) => u.telegramId === telegramId);
  if (buyer?.referredBy && !buyer.referralRewarded && buyer.referredBy !== buyer.telegramId) {
    const referrer = granted.store.users.find(
      (u) => u.telegramId === buyer.referredBy,
    );
    if (referrer && !referrer.blocked) {
      const refPlan =
        referrer.activePlanName || `Бонус за друга (+${REFERRAL_BONUS_DAYS} дн.)`;
      const refGranted = grantSubscription(
        granted.store,
        referrer.telegramId,
        refPlan,
        REFERRAL_BONUS_DAYS,
        0,
        now,
      );
      granted = { store: refGranted.store, user: buyer };
      const updatedRef = granted.store.users.find(
        (u) => u.telegramId === referrer.telegramId,
      );
      const updatedBuyer = granted.store.users.find(
        (u) => u.telegramId === buyer.telegramId,
      );
      if (updatedBuyer) {
        updatedBuyer.referralRewarded = true;
      }
      if (updatedRef) {
        updatedRef.referralCount = (updatedRef.referralCount || 0) + 1;
        updatedRef.referralDaysEarned =
          (updatedRef.referralDaysEarned || 0) + REFERRAL_BONUS_DAYS;
        const refExpiry = updatedRef.subscriptionExpiresAt
          ? formatDateRu(updatedRef.subscriptionExpiresAt)
          : 'активна';
        const bonusText = [
          `🎁 Реферальный бонус +${REFERRAL_BONUS_DAYS} дн.!`,
          '━━━━━━━━━━',
          `Ваш друг @${buyer.username} оплатил подписку.`,
          `Подписка продлена до ${refExpiry}.`,
          `Всего приглашено: ${updatedRef.referralCount} · Бонусов: +${updatedRef.referralDaysEarned} дн.`,
        ].join('\n');
        actions.push({
          type: 'notify_user',
          telegramId: updatedRef.telegramId,
          text: bonusText,
          html: formatRichMessageHtml(bonusText),
        });
      }
    }
  }

  return {
    store: granted.store,
    actions,
  };
}

/**
 * Finds active non-admin subscribers whose subscription expires within 24 hours
 * and who haven't yet received a renewal reminder for their current expiry date.
 */
export function findUsersNeedingRenewalReminder(
  store: BotStoreData,
  now: Date = new Date(),
): BotUser[] {
  const nowMs = now.getTime();
  const oneDayMs = 86_400_000;
  return store.users.filter((u) => {
    if (u.blocked || u.role === 'admin' || !u.subscriptionExpiresAt) return false;
    const expMs = new Date(u.subscriptionExpiresAt).getTime();
    const remaining = expMs - nowMs;
    if (remaining <= 0 || remaining > oneDayMs) return false;
    if (u.renewalReminderSentForExpiry === u.subscriptionExpiresAt) return false;
    return true;
  });
}

export function buildRenewalReminderPayload(
  store: BotStoreData,
  user: BotUser,
  now: Date = new Date(),
): { text: string; html: string; buttons: BotInlineButton[][] } {
  const hoursLeft = Math.max(
    1,
    Math.round(
      ((user.subscriptionExpiresAt
        ? new Date(user.subscriptionExpiresAt).getTime()
        : now.getTime()) -
        now.getTime()) /
        3_600_000,
    ),
  );
  const text = [
    '⏰ Подписка скоро закончится!',
    '━━━━━━━━━━',
    `До окончания доступа осталось ≈ ${hoursLeft} ч. (до ${formatDateRu(user.subscriptionExpiresAt || '')}).`,
    'Продлите сейчас в один клик, чтобы не потерять доступ к /find и мгновенным пушам:',
    '',
    formatTariffsText(store.tariffs),
  ].join('\n');
  return {
    text,
    html: formatRichMessageHtml(text),
    buttons: buildBuyButtons(store.tariffs),
  };
}

export function selectBroadcastTargets(
  store: BotStoreData,
  audience: BroadcastAudience,
  now: Date = new Date(),
): BotUser[] {
  return store.users.filter((u) => {
    if (u.blocked) return false;
    if (audience === 'all') return true;
    const active = hasActiveSubscription(u, now);
    return audience === 'subscribed' ? active : !active;
  });
}

export function upsertUsernameChecks(
  store: BotStoreData,
  records: UsernameCheckRecord[],
): BotStoreData {
  if (records.length === 0) return store;
  const next = cloneStore(store);
  const byName = new Map(next.checks.map((c) => [c.username, c]));
  for (const r of records) {
    byName.set(r.username, r);
  }
  next.checks = [...byName.values()]
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))
    .slice(0, 500);
  return next;
}

export function markUsernameLocked(
  store: BotStoreData,
  rawUsername: string,
  note = 'Ограничен Telegram (недоступен к применению)',
  now: Date = new Date(),
): BotStoreData {
  const clean = normalizeUsername(rawUsername);
  if (!isValidUsername(clean)) return store;
  const next = cloneStore(store);
  const existing = next.checks.find((c) => c.username === clean);
  const est = estimateTon(clean);
  const record: UsernameCheckRecord = {
    username: clean,
    estimateTon: existing?.estimateTon ?? est.ton,
    isWord: existing?.isWord ?? est.isWord,
    status: 'locked',
    confirmed: true,
    skipped: true,
    note,
    checkedAt: now.toISOString(),
  };
  return upsertUsernameChecks(next, [record]);
}

export function saveUsernameRecord(
  store: BotStoreData,
  opts: {
    username: string;
    telegramId: string;
    estimateTon?: number | null;
    channelId?: string;
    link?: string;
  },
  now: Date = new Date(),
): { store: BotStoreData; record: SavedUsernameRecord; alreadySaved: boolean } {
  const next = cloneStore(store);
  const clean = normalizeUsername(opts.username);
  const existing = next.saved.find((s) => s.username === clean);
  if (existing) {
    return { store: next, record: existing, alreadySaved: true };
  }
  const checkRow = next.checks.find((c) => c.username === clean);
  const packRow = next.pack.find((p) => p.username === clean);
  const record: SavedUsernameRecord = {
    username: clean,
    channelId: opts.channelId || `saved_${now.getTime()}`,
    link: opts.link || `https://t.me/${clean}`,
    estimateTon:
      opts.estimateTon ?? checkRow?.estimateTon ?? packRow?.estimateTon ?? null,
    savedByTelegramId: opts.telegramId,
    createdAt: now.toISOString(),
  };
  next.saved.unshift(record);
  if (checkRow) {
    checkRow.status = 'taken';
    checkRow.confirmed = true;
  }
  return { store: next, record, alreadySaved: false };
}

export function parseBulkPackLines(
  rawText: string,
  defaultCategory = 'Основная пачка',
  now: Date = new Date(),
): PackEntry[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: PackEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().startsWith('username;')) {
      continue;
    }

    if (line.includes(';') && !line.includes('|')) {
      const parts = line.split(';').map((p) => p.trim());
      const cleaned = normalizeQuery(parts[0] || '');
      if (!cleaned) continue;
      const estimateTonRaw = Number(parts[3]);
      entries.push({
        id: `pack_${now.getTime()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        username: cleaned,
        displayValue: `@${cleaned}`,
        category: defaultCategory,
        note: parts[1] ? `Канал ${parts[1]}` : 'Импорт CSV',
        estimateTon:
          Number.isFinite(estimateTonRaw) && estimateTonRaw > 0
            ? estimateTonRaw
            : null,
        link: parts[2] || `https://t.me/${cleaned}`,
        createdAt: now.toISOString(),
      });
      continue;
    }

    const parts = line.split('|').map((p) => p.trim());
    const rawUser = parts[0] || '';
    const cleaned = normalizeQuery(rawUser);
    if (!cleaned) continue;
    const displayValue = rawUser.startsWith('@') ? rawUser : `@${cleaned}`;
    const maybeTon = parts[3] ? Number(parts[3].replace(/[^\d.]/g, '')) : NaN;
    entries.push({
      id: `pack_${now.getTime()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      username: cleaned,
      displayValue,
      category: parts[1] || defaultCategory,
      note: parts[2] || 'Добавлено в пачку',
      estimateTon: Number.isFinite(maybeTon) && maybeTon > 0 ? maybeTon : null,
      link: `https://t.me/${cleaned}`,
      createdAt: now.toISOString(),
    });
  }
  return entries;
}

function checkUserAccess(
  store: BotStoreData,
  user: BotUser,
  now: Date,
): { allowed: boolean; accessType: SearchLog['accessType'] } {
  const isPaid = hasActiveSubscription(user, now);
  if (!store.settings.paywallEnabled) {
    return { allowed: true, accessType: user.role === 'admin' ? 'admin' : 'paid' };
  }
  if (user.role === 'admin') {
    return { allowed: true, accessType: 'admin' };
  }
  if (isPaid) {
    return { allowed: true, accessType: 'paid' };
  }
  if (user.freeSearchesLeft > 0) {
    return { allowed: true, accessType: 'free_trial' };
  }
  return { allowed: false, accessType: 'denied' };
}

function denyWithPaywall(
  store: BotStoreData,
  user: BotUser,
  query: string,
  now: Date,
): BotEngineResult {
  store.logs.unshift({
    id: `log_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    telegramId: user.telegramId,
    username: user.username,
    query,
    foundCount: 0,
    accessType: 'denied',
    timestamp: now.toISOString(),
  });
  store.logs = store.logs.slice(0, 100);

  const isEn = user.lang === 'en';
  const paywallHeader = isEn
    ? getBotLocalizedCopy('en').paywall
    : store.settings.texts.paywall;
  const paywallText = `${paywallHeader}\n━━━━━━━━━━\n${formatTariffsText(store.tariffs)}`;
  const buttons: BotInlineButton[][] = [
    ...buildBuyButtons(store.tariffs),
    [
      {
        text: isEn ? '🤝 Invite a friend (+3 days)' : '🤝 Пригласить друга (+3 дн.)',
        callbackData: 'cmd:ref',
      },
    ],
  ];
  return {
    store,
    actions: [makeMessageAction(paywallText, buttons)],
  };
}

export function buildReferralLink(
  telegramId: string,
  botUsername?: string,
): string {
  const cleanBot = (botUsername || '').replace(/^@+/, '').trim();
  return cleanBot
    ? `https://t.me/${cleanBot}?start=ref_${telegramId}`
    : `ref_${telegramId}`;
}

export function addWatchlistEntry(
  store: BotStoreData,
  ownerTelegramId: string,
  rawUsername: string,
  now: Date = new Date(),
): {
  store: BotStoreData;
  entry?: WatchlistEntry;
  alreadyExists?: boolean;
  error?: string;
} {
  const clean = normalizeUsername(rawUsername);
  if (!isValidUsername(clean)) {
    return {
      store,
      error: 'Укажите латинский юз из 5–8 букв без цифр, например: /watch music',
    };
  }
  const next = cloneStore(store);
  next.watchlist = next.watchlist ?? [];
  const existing = next.watchlist.find(
    (w) => w.ownerTelegramId === ownerTelegramId && w.username === clean,
  );
  if (existing) {
    return { store: next, entry: existing, alreadyExists: true };
  }
  const userCount = next.watchlist.filter(
    (w) => w.ownerTelegramId === ownerTelegramId,
  ).length;
  if (userCount >= 25) {
    return {
      store: next,
      error: 'Лимит снайпера — 25 отслеживаемых юзов. Удалите лишние в /watchlist.',
    };
  }
  const known = next.checks.find((c) => c.username === clean);
  const entry: WatchlistEntry = {
    id: `w_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    username: clean,
    ownerTelegramId,
    lastStatus: known ? known.status : 'unknown',
    lastCheckedAt: known ? known.checkedAt : null,
    notifiedAt: null,
    createdAt: now.toISOString(),
  };
  next.watchlist.unshift(entry);
  return { store: next, entry, alreadyExists: false };
}

export function removeWatchlistEntry(
  store: BotStoreData,
  ownerTelegramId: string,
  rawUsername: string,
): { store: BotStoreData; removed: boolean; username: string } {
  const clean = normalizeUsername(rawUsername);
  const next = cloneStore(store);
  const list = next.watchlist ?? [];
  const filtered = list.filter(
    (w) => !(w.ownerTelegramId === ownerTelegramId && w.username === clean),
  );
  next.watchlist = filtered;
  return { store: next, removed: filtered.length < list.length, username: clean };
}

export function buildExportPackContent(
  store: BotStoreData,
  now: Date = new Date(),
): { filename: string; content: string; count: number } {
  const datePart = now.toISOString().slice(0, 10);
  const seen = new Set<string>();
  const lines: string[] = [
    `# Gem Hunter Export (${datePart})`,
    '# username | estimate_ton | link | source',
    '',
  ];
  let count = 0;

  for (const c of store.checks) {
    if (c.status !== 'free' || c.skipped || seen.has(c.username)) continue;
    seen.add(c.username);
    count += 1;
    lines.push(
      `@${c.username} | ${c.estimateTon} TON | https://t.me/${c.username} | Свободен (Fragment/t.me)`,
    );
  }
  for (const s of store.saved) {
    if (seen.has(s.username)) continue;
    seen.add(s.username);
    count += 1;
    lines.push(
      `@${s.username} | ${s.estimateTon ?? '-'} TON | ${s.link} | Сохранён`,
    );
  }
  for (const p of store.pack) {
    if (seen.has(p.username)) continue;
    seen.add(p.username);
    count += 1;
    lines.push(
      `${p.displayValue} | ${p.estimateTon ?? '-'} TON | ${p.link || `https://t.me/${p.username}`} | ${p.category}`,
    );
  }

  return {
    filename: `gems-pack-${datePart}.txt`,
    content: lines.join('\n'),
    count,
  };
}

export function processBotInput(
  inputStore: BotStoreData,
  input: BotIncomingInput,
  now: Date = new Date(),
): BotEngineResult {
  const store = cloneStore(inputStore);
  const { user, grantedTrialText } = upsertUser(store, input, now);

  if (user.blocked) {
    return {
      store,
      actions: [makeMessageAction('Ваш аккаунт ограничен администратором.')],
    };
  }

  // Handle inline callback buttons
  if (input.callbackData) {
    const cb = input.callbackData.trim();
    if (cb === 'cmd:menu') {
      const text = formatMainMenuText({ user, store, now });
      const buttons = buildMainMenuButtons(store, user, input.miniAppUrl);
      return {
        store,
        actions: [makeEditAction(text, buttons)],
      };
    }
    if (cb === 'cmd:check_menu') {
      const limitInfo = getUserDailyLimitInfo(user, now);
      const text = [
        '💎 **Оценка юзернейма (Gemini 4 Hydrogen)**',
        '━━━━━━━━━━',
        '• **Как проверить:** отправьте в чат <code>/check слово</code> (например: <code>/check aurora</code>)',
        '• **Анализ нейросети:** длина, благозвучие, категория, ориентир ценности в TON и вердикт',
        `• **Ваш лимит оценок:** ${limitInfo.remaining} из ${limitInfo.max} на сегодня`,
        '━━━━━━━━━━',
        '• **Liquid Glass Mini App:** также доступен быстрый чек в приложении:',
      ].join('\n');
      const effMiniApp = resolveEffectiveMiniAppUrl(
        input.miniAppUrl,
        store.settings.miniAppUrl,
      );
      return {
        store,
        actions: [
          makeEditAction(text, [
            ...(effMiniApp
              ? [[{ text: '📱 Открыть Mini App', webAppUrl: effMiniApp }]]
              : []),
            [{ text: '◀️ Главное меню', callbackData: 'cmd:menu' }],
          ]),
        ],
      };
    }
    if (cb === 'cmd:ai_info') {
      const text = [
        '🤖 **ИИ-ассистент (Gemini 4 Hydrogen)**',
        '━━━━━━━━━━',
        '• **Возможности:** подбор редких юзернеймов, консультация по нишам и Fragment',
        '• **Как общаться:** просто напишите любое сообщение без слеша (/) прямо в чат',
        '• **Сохранение:** сообщения живого диалога с ИИ остаются в истории переписки',
        '• **Команда:** <code>/ask ваш вопрос</code>',
      ].join('\n');
      return {
        store,
        actions: [
          makeEditAction(text, [
            [{ text: '◀️ Главное меню', callbackData: 'cmd:menu' }],
          ]),
        ],
      };
    }
    if (cb === 'cmd:find') {
      return handleFind(store, user, '', now);
    }
    if (cb === 'cmd:buy') {
      const text = `💳 Выберите тариф для оплаты:\n━━━━━━━━━━\n${formatTariffsText(store.tariffs)}\n\n🔑 Есть ключ? Введите: /activate КЛЮЧ`;
      return {
        store,
        actions: [makeMessageAction(text, buildBuyButtons(store.tariffs))],
      };
    }
    if (cb === 'cmd:profile') {
      return handleProfile(store, user, now);
    }
    if (cb === 'cmd:ref') {
      return handleReferral(store, user, input.botUsername);
    }
    if (cb === 'cmd:filters') {
      return handleFilters(store, user, '', false);
    }
    if (cb === 'cmd:watchlist') {
      return handleWatchlist(store, user, false);
    }
    if (cb === 'cmd:export') {
      return handleExportPack(store, user, now);
    }
    if (cb === 'watch:check') {
      const access = checkUserAccess(store, user, now);
      if (!access.allowed) {
        return denyWithPaywall(store, user, '/watchlist', now);
      }
      return {
        store,
        actions: [{ type: 'watch_check_now' }],
      };
    }
    if (cb.startsWith('watch:')) {
      const target = normalizeUsername(cb.slice(6));
      const access = checkUserAccess(store, user, now);
      if (!access.allowed) {
        return denyWithPaywall(store, user, `/watch @${target}`, now);
      }
      const added = addWatchlistEntry(store, user.telegramId, target, now);
      if (added.error) {
        return { store: added.store, actions: [makeMessageAction(added.error)] };
      }
      return {
        store: added.store,
        actions: [
          { type: 'watch_check_now', username: target },
          makeMessageAction(
            `🎯 @${target} добавлен в Снайпер-вотчлист! Проверяю статус и пришлю мгновенный пуш, как только он освободится или появится на Fragment.`,
            [[{ text: '👀 Мой вотчлист', callbackData: 'cmd:watchlist' }]],
          ),
        ],
      };
    }
    if (cb.startsWith('unwatch:')) {
      const target = normalizeUsername(cb.slice(8));
      const removed = removeWatchlistEntry(store, user.telegramId, target);
      return handleWatchlist(
        removed.store,
        user,
        true,
        removed.removed ? `🗑 @${target} убран из вотчлиста.` : undefined,
      );
    }
    if (cb === 'cmd:admin') {
      if (user.role !== 'admin') {
        return {
          store,
          actions: [makeMessageAction('Раздел доступен только администратору.')],
        };
      }
      return handleAdminPanel(store, now, true);
    }
    if (cb.startsWith('adm:')) {
      if (user.role !== 'admin') {
        return {
          store,
          actions: [makeMessageAction('Раздел доступен только администратору.')],
        };
      }
      if (cb.startsWith('adm:user:')) {
        const targetId = cb.slice(9).trim();
        return handleAdminUserView(store, targetId, now, true);
      }
      if (cb.startsWith('adm:grant:')) {
        const rest = cb.slice(10).split(':');
        const targetId = rest[0] || '';
        const days = Math.max(1, Number(rest[1]) || 7);
        const target = store.users.find((u) => u.telegramId === targetId);
        if (!target) {
          return handleAdminPanel(store, now, true, 'Пользователь не найден в базе.');
        }
        const planName =
          days >= 3650
            ? 'Безлимит (навсегда)'
            : days === 1
              ? 'Тест · 1 день'
              : days === 7
                ? 'Подписка · 1 неделя'
                : days === 30
                  ? 'Подписка · 1 месяц'
                  : `Доступ на ${days} дн.`;
        const granted = grantSubscription(store, targetId, planName, days, 0, now);
        const expiry = granted.user?.subscriptionExpiresAt
          ? formatDateRu(granted.user.subscriptionExpiresAt)
          : 'активна';
        const cardRes = handleAdminUserView(
          granted.store,
          targetId,
          now,
          true,
          `✅ Выдана подписка «${planName}» (до ${expiry}).`,
        );
        if (targetId !== user.telegramId) {
          const userNotice = [
            '🎁 Вам выдана бесплатная подписка!',
            '━━━━━━━━━━',
            `Тариф: ${planName}`,
            `Действует до: ${expiry}`,
            '',
            'Теперь открыты /find, /check и личные фильтры.',
          ].join('\n');
          cardRes.actions.push({
            type: 'notify_user',
            telegramId: targetId,
            text: userNotice,
            html: formatRichMessageHtml(userNotice),
            buttons: [
              [
                { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
                { text: '🎯 Фильтры', callbackData: 'cmd:filters' },
              ],
            ],
          });
        }
        return cardRes;
      }
      if (cb.startsWith('adm:revoke:')) {
        const targetId = cb.slice(11).trim();
        const target = store.users.find((u) => u.telegramId === targetId);
        if (!target) {
          return handleAdminPanel(store, now, true, 'Пользователь не найден в базе.');
        }
        target.subscriptionExpiresAt = null;
        target.activePlanName = null;
        return handleAdminUserView(
          store,
          targetId,
          now,
          true,
          '❌ Подписка пользователя сброшена.',
        );
      }
      if (cb.startsWith('adm:key:')) {
        const days = Math.max(1, Number(cb.slice(8)) || 7);
        const isForever = days >= 3650;
        const tariffName = isForever
          ? 'Безлимит (навсегда)'
          : `Ключ · ${days} дн.`;
        const tag = isForever ? 'VIP' : `${days}D`;
        const code = `PACK-${tag}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const key: AccessKey = {
          id: `key_${now.getTime()}_${Math.random().toString(36).slice(2, 5)}`,
          code,
          tariffId: 'custom',
          tariffName,
          durationDays: days,
          maxUses: 1,
          usedCount: 0,
          active: true,
          createdAt: now.toISOString(),
          redeemedBy: [],
        };
        store.keys.unshift(key);
        const text = [
          `🔑 Одноразовый ключ создан (${tariffName})`,
          '━━━━━━━━━━',
          `Код: ${code}`,
          `Перешлите другу команду: /activate ${code}`,
        ].join('\n');
        return {
          store,
          actions: [
            makeEditAction(text, [
              [{ text: '⬅️ Назад в админку', callbackData: 'cmd:admin' }],
            ]),
          ],
        };
      }
    }
    if (cb === 'cmd:help') {
      return {
        store,
        actions: [
          makeMessageAction(store.settings.texts.help, [
            [{ text: '◀️ Главное меню', callbackData: 'cmd:menu' }],
          ]),
        ],
      };
    }
    if (cb.startsWith('save:')) {
      const target = normalizeUsername(cb.slice(5));
      if (!isValidUsername(target)) {
        return {
          store,
          actions: [
            makeEditAction('Юз должен состоять из 5–8 латинских букв.'),
          ],
        };
      }
      return {
        store,
        actions: [{ type: 'save_username', username: target, editMessage: true }],
      };
    }
    if (cb.startsWith('skip:')) {
      const target = normalizeUsername(cb.slice(5));
      const row = store.checks.find((c) => c.username === target);
      if (row) row.skipped = true;
      return {
        store,
        actions: [makeEditAction(`@${target} пропущен.`)],
      };
    }
    if (cb.startsWith('lock:')) {
      const target = normalizeUsername(cb.slice(5));
      if (!isValidUsername(target)) {
        return {
          store,
          actions: [makeEditAction('Некорректный юзернейм.')],
        };
      }
      const nextStore = markUsernameLocked(
        store,
        target,
        'Ограничен Telegram (отмечен пользователем как недоступный)',
        now,
      );
      return {
        store: nextStore,
        actions: [
          makeEditAction(
            `⛔ @${target} помечен как ограниченный Telegram.\nОн навсегда исключён из будущей выдачи для всех пользователей.`,
            [[{ text: '🔄 Найти замену', callbackData: 'cmd:find' }]],
          ),
        ],
      };
    }
    if (cb.startsWith('flt:')) {
      const pf = ensurePersonalFilter(user);
      if (cb.startsWith('flt:ton:')) {
        const val = cb.slice(8);
        if (val === 'global') {
          pf.minTon = null;
        } else {
          const num = Number(val);
          if (Number.isFinite(num) && num >= 1) {
            pf.minTon = pf.minTon === num ? null : num;
          }
        }
      } else if (cb === 'flt:words') {
        const eff = getEffectiveFilter(store.settings, pf);
        pf.wordsOnly = !eff.wordsOnly;
      } else if (cb === 'flt:notify') {
        pf.notifyOnFind = !pf.notifyOnFind;
      } else if (cb.startsWith('flt:pat:')) {
        const pat = cb.slice(8) as UsernamePattern;
        if (['any', 'palindrome', 'cvcvc', 'rare_free', 'doubles'].includes(pat)) {
          pf.pattern = pat;
        }
      } else if (cb.startsWith('flt:len:')) {
        const len = cb.slice(8) as UsernameLengthMode;
        if (['any', '5', '6', '7_8'].includes(len)) {
          pf.lengthMode = len;
        }
      } else if (cb.startsWith('flt:mask:')) {
        const nextMask = normalizeFilterMask(cb.slice(9));
        pf.mask = pf.mask === nextMask ? '' : nextMask;
      } else if (cb === 'flt:reset') {
        pf.minTon = null;
        pf.wordsOnly = null;
        pf.pattern = 'any';
        pf.lengthMode = 'any';
        pf.prefix = '';
        pf.mask = '';
        pf.notifyOnFind = true;
      }
      user.personalFilter = pf;
      return handleFilters(store, user, '', true);
    }
    if (cb.startsWith('set:')) {
      if (user.role !== 'admin') {
        return {
          store,
          actions: [
            makeMessageAction('Менять глобальные настройки бота может только владелец. Для себя используйте /filters.'),
          ],
        };
      }
      if (cb.startsWith('set:ton:')) {
        const val = Number(cb.slice(8));
        if (Number.isFinite(val) && val >= 1) {
          store.settings.minTon = val;
        }
      } else if (cb === 'set:words') {
        store.settings.wordsOnly = !store.settings.wordsOnly;
      } else if (cb === 'set:auto') {
        store.settings.autoEnabled = !store.settings.autoEnabled;
      } else if (cb.startsWith('set:interval:')) {
        const mins = Number(cb.slice(13));
        if ([1, 5, 10, 30, 60].includes(mins)) {
          store.settings.autoIntervalMinutes = mins;
        }
      }
      return {
        store,
        actions: [
          makeEditAction(formatSettingsText(store), buildSettingsButtons(store)),
        ],
      };
    }
    if (cb.startsWith('pay:')) {
      const tariffId = cb.slice(4);
      const tariff = store.tariffs.find((t) => t.id === tariffId && t.active);
      if (!tariff) {
        return {
          store,
          actions: [makeMessageAction('Выбранный тариф больше не активен.')],
        };
      }
      const fallbackText = `Счёт на оплату: ${tariff.name} — ${tariff.starsPrice} ⭐. Нажмите кнопку оплаты в Telegram или активируйте ключ командой /activate КЛЮЧ.`;
      return {
        store,
        actions: [
          {
            type: 'send_invoice',
            tariff,
            title: tariff.name,
            description: `${tariff.audience} · Доступ к /find и /check на ${tariff.durationDays} дн.`,
            amountStars: tariff.starsPrice,
            payload: `tariff:${tariff.id}:${user.telegramId}`,
            fallbackHtml: formatRichMessageHtml(fallbackText),
          },
        ],
      };
    }
    if (cb.startsWith('cpay:')) {
      const tariffId = cb.slice(5);
      const tariff = store.tariffs.find((t) => t.id === tariffId && t.active);
      if (!tariff) {
        return {
          store,
          actions: [makeMessageAction('Выбранный тариф больше не активен.')],
        };
      }
      const amountUsdt = getTariffUsdtPrice(tariff);
      const fallbackText = `Счёт CryptoBot: ${tariff.name} — ${amountUsdt} USDT (или TON). Нажмите «Оплатить» и затем «Проверить оплату».`;
      return {
        store,
        actions: [
          {
            type: 'create_crypto_invoice',
            tariff,
            amountUsdt,
            fallbackText,
            fallbackHtml: formatRichMessageHtml(fallbackText),
          },
        ],
      };
    }
    if (cb.startsWith('ccheck:')) {
      const invoiceId = cb.slice(7).trim();
      return {
        store,
        actions: [{ type: 'check_crypto_invoice', invoiceId }],
      };
    }
  }

  const rawText = (input.text || '').trim();
  if (!rawText) {
    return {
      store,
      actions: [
        makeMessageAction(
          'Напишите /find для поиска красивых юзов или задайте любой вопрос в чат!',
        ),
      ],
    };
  }

  // Non-command plain text: route to free Gemini AI auto-responder (with safety/coding guardrails) when enabled
  if (!rawText.startsWith('/')) {
    if (store.settings.aiChatEnabled !== false) {
      return {
        store,
        actions: [
          {
            type: 'ai_chat_reply',
            userText: rawText,
            username: user.username,
          },
        ],
      };
    }
    return {
      store,
      actions: [
        makeMessageAction(
          'Напишите /find для поиска свободных юзов, /check слово для проверки, /filters для маски или /help для списка команд.',
        ),
      ],
    };
  }

  const [rawCmd, ...restParts] = rawText.split(/\s+/);
  const command = rawCmd.split('@')[0].toLowerCase();
  const argText = restParts.join(' ').trim();
  const effectiveMiniApp = resolveEffectiveMiniAppUrl(
    input.miniAppUrl,
    store.settings.miniAppUrl,
  );
  const hasPublicMiniAppUrl = Boolean(effectiveMiniApp);

  if (command === '/start') {
    let refLinkedBanner = '';
    if (argText.startsWith('ref_')) {
      const referrerId = argText.slice(4).trim();
      if (
        /^\d+$/.test(referrerId) &&
        referrerId !== user.telegramId &&
        !user.referredBy &&
        !user.referralRewarded &&
        user.starsSpent === 0
      ) {
        const referrer = store.users.find((u) => u.telegramId === referrerId);
        if (referrer) {
          user.referredBy = referrer.telegramId;
          refLinkedBanner = `\n\n🎁 Вы перешли по приглашению @${referrer.username}. При первой оплате подписки друг получит +${REFERRAL_BONUS_DAYS} дн. бонусом!`;
        }
      }
    }

    const isEn = user.lang === 'en';
    const trialBanner = grantedTrialText ? `\n\n${grantedTrialText}` : '';
    const buttons: BotInlineButton[][] = isEn
      ? [
          [
            { text: '🔎 Find gems', callbackData: 'cmd:find' },
            { text: '💳 Subscribe (Stars / USDT)', callbackData: 'cmd:buy' },
          ],
          [
            { text: '🎭 Masks & Filters', callbackData: 'cmd:filters' },
            { text: '🎯 Sniper /watch', callbackData: 'cmd:watchlist' },
          ],
          [
            { text: '📄 Export .txt', callbackData: 'cmd:export' },
            { text: '🤝 Invite (+3d)', callbackData: 'cmd:ref' },
          ],
          ...(hasPublicMiniAppUrl
            ? [[{ text: '📱 Open Mini App', webAppUrl: effectiveMiniApp }]]
            : []),
          ...(user.role === 'admin'
            ? [[{ text: '👑 Admin Panel', callbackData: 'cmd:admin' }]]
            : []),
          [
            { text: '👤 Profile', callbackData: 'cmd:profile' },
            { text: '❓ Help', callbackData: 'cmd:help' },
          ],
        ]
      : [
          [
            { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
            { text: '💳 Подписка (Stars / USDT)', callbackData: 'cmd:buy' },
          ],
          [
            { text: '🎭 Маски и фильтры', callbackData: 'cmd:filters' },
            { text: '🎯 Снайпер /watch', callbackData: 'cmd:watchlist' },
          ],
          [
            { text: '📄 Экспорт .txt', callbackData: 'cmd:export' },
            { text: '🤝 Друзья (+3 дн.)', callbackData: 'cmd:ref' },
          ],
          ...(hasPublicMiniAppUrl
            ? [[{ text: '📱 Открыть Mini App', webAppUrl: effectiveMiniApp }]]
            : []),
          ...(user.role === 'admin'
            ? [[{ text: '👑 Админ: выдать подписку', callbackData: 'cmd:admin' }]]
            : []),
          [
            { text: '👤 Профиль', callbackData: 'cmd:profile' },
            { text: '❓ Помощь', callbackData: 'cmd:help' },
          ],
        ];
    const welcomeText = isEn
      ? getBotLocalizedCopy('en').welcome
      : store.settings.texts.welcome;
    return {
      store,
      actions: [
        makeMessageAction(
          `${welcomeText}${refLinkedBanner}${trialBanner}`,
          buttons,
        ),
      ],
    };
  }

  if (command === '/app' || command === '/miniapp') {
    if (!effectiveMiniApp) {
      return {
        store,
        actions: [
          makeMessageAction(
            user.lang === 'en'
              ? 'Mini App is currently running on a private dev address (Google sign-in required). Publish the app or set a public HTTPS URL in the control panel («Texts & Deploy»). Meanwhile, all features work directly in chat:'
              : 'Mini App пока работает на приватном dev-адресе (он просит вход в Google). Нажмите Publish или проверьте публичный HTTPS-адрес в панели («Тексты и запуск»), а пока все функции доступны прямо здесь в чате:',
            [
              [
                {
                  text: user.lang === 'en' ? '🔎 Find gems' : '🔎 Найти юзы',
                  callbackData: 'cmd:find',
                },
                {
                  text: user.lang === 'en' ? '🎭 Filters' : '🎭 Фильтры',
                  callbackData: 'cmd:filters',
                },
              ],
              [
                {
                  text: user.lang === 'en' ? '🎯 Sniper' : '🎯 Снайпер',
                  callbackData: 'cmd:watchlist',
                },
                {
                  text: user.lang === 'en' ? '💳 Subscribe' : '💳 Подписка',
                  callbackData: 'cmd:buy',
                },
              ],
            ],
          ),
        ],
      };
    }
    return {
      store,
      actions: [
        makeMessageAction(
          user.lang === 'en'
            ? 'Tap below to open the Liquid Glass Mini App:'
            : 'Нажмите кнопку ниже, чтобы открыть Mini App для поиска юзов и управления подпиской:',
          [[{ text: user.lang === 'en' ? '📱 Open Mini App' : '📱 Открыть Mini App', webAppUrl: effectiveMiniApp }]],
        ),
      ],
    };
  }

  if (command === '/help') {
    const helpText =
      user.lang === 'en'
        ? getBotLocalizedCopy('en').help
        : store.settings.texts.help;
    return {
      store,
      actions: [makeMessageAction(helpText)],
    };
  }

  if (command === '/profile') {
    return handleProfile(store, user, now);
  }

  if (command === '/ref') {
    return handleReferral(store, user, input.botUsername);
  }

  if (command === '/filters' || command === '/filter') {
    return handleFilters(store, user, argText, false);
  }

  if (command === '/watch') {
    const access = checkUserAccess(store, user, now);
    if (!access.allowed) {
      return denyWithPaywall(store, user, `/watch ${argText}`, now);
    }
    const target = normalizeUsername(argText.split(/\s+/)[0] || '');
    const added = addWatchlistEntry(store, user.telegramId, target, now);
    if (added.error) {
      return { store: added.store, actions: [makeMessageAction(added.error)] };
    }
    return {
      store: added.store,
      actions: [
        { type: 'watch_check_now', username: target },
        makeMessageAction(
          added.alreadyExists
            ? `🎯 @${target} уже есть в вашем вотчлисте. Запускаю свежую проверку статуса…`
            : `🎯 @${target} добавлен в Снайпер-вотчлист! Проверяю статус и пришлю мгновенный пуш, как только юз освободится или появится на Fragment.`,
          [[{ text: '👀 Мой вотчлист', callbackData: 'cmd:watchlist' }]],
        ),
      ],
    };
  }

  if (command === '/watchlist') {
    return handleWatchlist(store, user, false);
  }

  if (command === '/unwatch') {
    const target = normalizeUsername(argText.split(/\s+/)[0] || '');
    if (!target) {
      return {
        store,
        actions: [makeMessageAction('Формат: /unwatch @username')],
      };
    }
    const removed = removeWatchlistEntry(store, user.telegramId, target);
    return {
      store: removed.store,
      actions: [
        makeMessageAction(
          removed.removed
            ? `🗑 @${removed.username} удалён из отслеживания.`
            : `@${removed.username} не найден в вашем вотчлисте.`,
        ),
      ],
    };
  }

  if (command === '/export') {
    return handleExportPack(store, user, now);
  }

  if (command === '/admin') {
    if (user.role !== 'admin') {
      return {
        store,
        actions: [makeMessageAction('Раздел доступен только администратору.')],
      };
    }
    return handleAdminPanel(store, now, false);
  }

  if (command === '/buy') {
    const text =
      user.lang === 'en'
        ? `💳 Available Plans:\n━━━━━━━━━━\n${formatTariffsText(store.tariffs)}\n\nInstant activation via Telegram Stars ⭐ or @CryptoBot (USDT / TON).\n🔑 Have a key? Send: /activate KEY`
        : `💳 Доступные тарифы:\n━━━━━━━━━━\n${formatTariffsText(store.tariffs)}\n\nОплата мгновенно в Telegram Stars ⭐ или криптой (@CryptoBot USDT/TON).\n🔑 Есть ключ? Введите: /activate КЛЮЧ`;
    return {
      store,
      actions: [makeMessageAction(text, buildBuyButtons(store.tariffs))],
    };
  }

  if (command === '/activate') {
    return handleActivate(store, user, argText, now);
  }

  if (command === '/find') {
    return handleFind(store, user, argText, now);
  }

  if (command === '/ask' || command === '/ai') {
    if (!argText) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Напишите вопрос после команды, например: /ask Какой дорогой юз придумать для крипто-канала? (Или просто напишите сообщение в чат!)',
          ),
        ],
      };
    }
    return {
      store,
      actions: [
        {
          type: 'ai_chat_reply',
          userText: argText,
          username: user.username,
        },
      ],
    };
  }

  if (command === '/check') {
    const target = normalizeUsername(argText.split(/\s+/)[0] || '');
    if (!isValidUsername(target)) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Напишите юз из 5–8 латинских букв без цифр, например: /check belto или /check aurora',
          ),
        ],
      };
    }
    const access = checkUserAccess(store, user, now);
    if (!access.allowed) {
      return denyWithPaywall(store, user, `/check @${target}`, now);
    }
    if (access.accessType === 'free_trial') {
      user.freeSearchesLeft -= 1;
    }
    user.totalSearches += 1;
    return {
      store,
      actions: [
        {
          type: 'run_live_check',
          username: target,
          checkingText: `Проверяю @${target}…`,
          checkingHtml: toBoldItalicHtml(`Проверяю @${target}…`),
        },
      ],
    };
  }

  if (command === '/save') {
    const target = normalizeUsername(argText.split(/\s+/)[0] || '');
    if (!isValidUsername(target)) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Напишите юз из 5–8 латинских букв без цифр, например: /save belto',
          ),
        ],
      };
    }
    const access = checkUserAccess(store, user, now);
    if (!access.allowed) {
      return denyWithPaywall(store, user, `/save @${target}`, now);
    }
    return {
      store,
      actions: [{ type: 'save_username', username: target, editMessage: false }],
    };
  }

  if (command === '/saved') {
    const list = store.saved;
    const text =
      list.length === 0
        ? 'Сохранённых юзов пока нет.'
        : [
            '📦 Сохранённые юзы:',
            '━━━━━━━━━━',
            ...list.map(
              (r) =>
                `💎 @${r.username}${r.estimateTon ? ` (≈ ${r.estimateTon} TON)` : ''} — ${r.link}`,
            ),
          ].join('\n');
    return {
      store,
      actions: [
        makeMessageAction(text, [
          [
            { text: '📄 Экспорт .txt', callbackData: 'cmd:export' },
            { text: '🔎 Найти ещё', callbackData: 'cmd:find' },
          ],
        ]),
      ],
    };
  }

  if (command === '/settings') {
    if (user.role !== 'admin') {
      return handleFilters(store, user, '', false);
    }
    return {
      store,
      actions: [
        makeMessageAction(formatSettingsText(store), buildSettingsButtons(store)),
      ],
    };
  }

  if (command === '/auto') {
    if (user.role !== 'admin') {
      return {
        store,
        actions: [
          makeMessageAction('Фоновый автопоиск может включать только администратор.'),
        ],
      };
    }
    store.settings.autoEnabled = true;
    return {
      store,
      actions: [
        makeMessageAction(
          `🤖 Фоновый поиск включён. Проверяю новую пачку каждые ${store.settings.autoIntervalMinutes} мин. и отправляю совпадения подписчикам по их личным фильтрам.`,
        ),
      ],
    };
  }

  if (command === '/stop') {
    if (user.role !== 'admin') {
      return {
        store,
        actions: [
          makeMessageAction('Фоновый автопоиск может отключать только администратор.'),
        ],
      };
    }
    store.settings.autoEnabled = false;
    return {
      store,
      actions: [makeMessageAction('⏸ Фоновый поиск выключен.')],
    };
  }

  if (command === '/stats') {
    const freeCount = store.checks.filter((c) => c.status === 'free' && !c.skipped).length;
    const fragCount = store.checks.filter((c) => c.status === 'fragment').length;
    const takenCount = store.checks.filter((c) => c.status === 'taken').length;
    const lockedCount = store.checks.filter((c) => c.status === 'locked').length;
    const activeSubs = store.users.filter((u) =>
      hasActiveSubscription(u, now),
    ).length;

    return {
      store,
      actions: [
        makeMessageAction(
          [
            '📊 Статистика бота',
            '━━━━━━━━━━',
            `🔍 Проверено юзов: ${store.checks.length}`,
            `🟢 Свободных в базе: ${freeCount}`,
            `🟣 На Fragment: ${fragCount} · 🔴 Занято: ${takenCount}`,
            `⛔ Ограничено в ТГ: ${lockedCount}`,
            `💎 Сохранённых юзов: ${store.saved.length}`,
            `📦 В ручной пачке: ${store.pack.length}`,
            `👑 Активных подписок: ${activeSubs} из ${store.users.length}`,
          ].join('\n'),
          [
            [
              { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
              { text: '🎯 Фильтры', callbackData: 'cmd:filters' },
            ],
          ],
        ),
      ],
    };
  }

  if (command === '/broadcast' && user.role === 'admin') {
    if (!argText) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Формат: /broadcast Текст новости или акции для рассылки по всей базе.',
          ),
        ],
      };
    }
    const targets = selectBroadcastTargets(store, 'all', now).filter(
      (u) => u.telegramId !== user.telegramId,
    );
    const bodyText = `📢 Новости бота\n━━━━━━━━━━\n${argText}`;
    const actions: BotAction[] = targets.map((t) => ({
      type: 'notify_user',
      telegramId: t.telegramId,
      text: bodyText,
      html: formatRichMessageHtml(bodyText),
      buttons: [[{ text: '🔎 Искать юзы', callbackData: 'cmd:find' }]],
    }));
    actions.unshift(
      makeMessageAction(
        `📢 Рассылка отправлена (${targets.length} получателей в базе).`,
      ),
    );
    return { store, actions };
  }

  if (command === '/addpack' && user.role === 'admin') {
    if (!argText) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Формат: /addpack @username | Категория | Заметка',
          ),
        ],
      };
    }
    const created = parseBulkPackLines(argText, 'Добавлено из Telegram', now);
    if (created.length === 0) {
      return {
        store,
        actions: [makeMessageAction('Не удалось распознать юз для добавления.')],
      };
    }
    store.pack.unshift(...created);
    return {
      store,
      actions: [
        makeMessageAction(
          `Добавлено в пачку: ${created.map((c) => c.displayValue).join(', ')}`,
        ),
      ],
    };
  }

  if (command === '/genkey' && user.role === 'admin') {
    const [firstArg, usesArg, codeArg] = argText.split(/\s+/).filter(Boolean);
    const parsedDays = firstArg && /^\d+$/.test(firstArg) ? Number(firstArg) : NaN;
    const isForever =
      firstArg?.toLowerCase() === 'forever' ||
      firstArg?.toLowerCase() === 'навсегда';

    let tariffId = 'custom';
    let tariffName = '';
    let durationDays = 30;

    if (isForever) {
      durationDays = 3650;
      tariffName = 'Безлимит (навсегда)';
    } else if (Number.isFinite(parsedDays) && parsedDays > 0) {
      durationDays = Math.floor(parsedDays);
      tariffName = `Ключ · ${durationDays} дн.`;
    } else {
      const matched =
        (firstArg
          ? store.tariffs.find(
              (t) =>
                t.id.toLowerCase() === firstArg.toLowerCase() ||
                t.name.toLowerCase().includes(firstArg.toLowerCase()),
            )
          : undefined) ||
        store.tariffs.find((t) => t.active) ||
        store.tariffs[0];
      if (!matched) {
        return {
          store,
          actions: [makeMessageAction('Нет активных тарифов. Укажите срок в днях: /genkey 7')],
        };
      }
      tariffId = matched.id;
      tariffName = matched.name;
      durationDays = matched.durationDays;
    }

    const maxUses =
      usesArg && /^\d+$/.test(usesArg) ? Math.max(1, Number(usesArg)) : 1;
    const code = (
      codeArg ||
      `PACK-${durationDays}D-${Math.random()
        .toString(36)
        .slice(2, 7)
        .toUpperCase()}`
    ).toUpperCase();

    const key: AccessKey = {
      id: `key_${now.getTime()}_${Math.random().toString(36).slice(2, 5)}`,
      code,
      tariffId,
      tariffName,
      durationDays,
      maxUses,
      usedCount: 0,
      active: true,
      createdAt: now.toISOString(),
      redeemedBy: [],
    };
    store.keys.unshift(key);
    return {
      store,
      actions: [
        makeMessageAction(
          `🔑 Создан ключ (${tariffName}, активаций: ${maxUses}):\n${code}`,
        ),
      ],
    };
  }

  if (command === '/grant' && user.role === 'admin') {
    const [targetArg, daysArg, ...planParts] = argText.split(/\s+/).filter(Boolean);
    if (!targetArg) {
      return {
        store,
        actions: [
          makeMessageAction(
            'Формат: /grant @username 7 (или /grant 123456789 30 VIP, или /grant @username навсегда). По умолчанию 30 дн.',
          ),
        ],
      };
    }
    let days = 30;
    let customPlanName: string | undefined;
    if (daysArg) {
      const lower = daysArg.toLowerCase();
      if (lower === 'forever' || lower === 'навсегда') {
        days = 3650;
        customPlanName = planParts.join(' ').trim() || 'Безлимит (навсегда)';
      } else if (/^\d+$/.test(daysArg)) {
        days = Math.max(1, Number(daysArg));
        customPlanName = planParts.join(' ').trim() || undefined;
      } else {
        customPlanName = [daysArg, ...planParts].join(' ').trim() || undefined;
      }
    }
    const res = grantFreeAccessByTarget(
      store,
      targetArg,
      days,
      now,
      customPlanName,
    );
    if (res.error || !res.user) {
      return {
        store,
        actions: [
          makeMessageAction(res.error || 'Не удалось выдать подписку.'),
        ],
      };
    }
    const expiry = res.user.subscriptionExpiresAt
      ? formatDateRu(res.user.subscriptionExpiresAt)
      : 'активна';
    const actions: BotAction[] = [
      makeMessageAction(
        `🎁 Подписка «${res.user.activePlanName}» выдана пользователю @${res.user.username} (ID: ${res.user.telegramId}) до ${expiry}.`,
      ),
    ];
    if (res.user.telegramId !== user.telegramId) {
      const userNotice = [
        '🎁 Вам выдана бесплатная подписка!',
        '━━━━━━━━━━',
        `Тариф: ${res.user.activePlanName}`,
        `Действует до: ${expiry}`,
        '',
        'Теперь открыты /find, /check и личные фильтры.',
      ].join('\n');
      actions.push({
        type: 'notify_user',
        telegramId: res.user.telegramId,
        text: userNotice,
        html: formatRichMessageHtml(userNotice),
        buttons: [
          [
            { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
            { text: '🎯 Фильтры', callbackData: 'cmd:filters' },
          ],
        ],
      });
    }
    return {
      store: res.store,
      actions,
    };
  }

  if (command === '/revoke' && user.role === 'admin') {
    const targetArg = argText.split(/\s+/)[0] || '';
    if (!targetArg) {
      return {
        store,
        actions: [makeMessageAction('Формат: /revoke @username или /revoke ID')],
      };
    }
    const handleLower = targetArg.replace(/^@+/, '').toLowerCase();
    const target = store.users.find(
      (u) =>
        u.telegramId === targetArg ||
        u.username.toLowerCase() === handleLower,
    );
    if (!target) {
      return {
        store,
        actions: [makeMessageAction('Пользователь не найден в базе.')],
      };
    }
    target.subscriptionExpiresAt = null;
    target.activePlanName = null;
    return {
      store,
      actions: [
        makeMessageAction(
          `Подписка пользователя @${target.username} отозвана.`,
        ),
      ],
    };
  }

  // Unknown command -> Section 10 #6
  return {
    store,
    actions: [
      makeMessageAction(
        `🤷 Не знаю такой команды.\n\n${store.settings.texts.help}`,
      ),
    ],
  };
}

function handleProfile(
  store: BotStoreData,
  user: BotUser,
  now: Date,
): BotEngineResult {
  const isActive = hasActiveSubscription(user, now);
  const daysLeft = getRemainingDays(user, now);
  const statusLine =
    user.role === 'admin'
      ? '👑 Статус: Администратор (безлимитный доступ)'
      : isActive
        ? `🟢 Статус: Активна (${user.activePlanName || 'Подписка'})\n⏳ Осталось: ${daysLeft} дн. (до ${formatDateRu(user.subscriptionExpiresAt || '')})`
        : '🔴 Статус: Подписка не активна';

  const trialLine =
    !isActive && user.freeSearchesLeft > 0
      ? `\n🎟 Пробных поисков: ${user.freeSearchesLeft}`
      : '';

  const eff = getEffectiveFilter(store.settings, user.personalFilter);
  const refCount = user.referralCount || 0;
  const refDays = user.referralDaysEarned || 0;

  const text = [
    `👤 Профиль (@${user.username})`,
    '━━━━━━━━━━',
    `${statusLine}${trialLine}`,
    `🔎 Всего поисков: ${user.totalSearches}`,
    `🎯 Личный фильтр: от ${eff.minTon} TON · ${patternLabelRu(eff.pattern)}${eff.prefix ? ` · @${eff.prefix}...` : ''}`,
    `🤝 Рефералы: ${refCount} (+${refDays} дн.)`,
  ].join('\n');

  const buttons: BotInlineButton[][] = [
    [
      { text: '🎯 Фильтры', callbackData: 'cmd:filters' },
      { text: '🤝 Рефералка (+3 дн.)', callbackData: 'cmd:ref' },
    ],
    ...(isActive
      ? [[{ text: '🔎 Искать юзы', callbackData: 'cmd:find' }]]
      : [[{ text: '💳 Оформить подписку', callbackData: 'cmd:buy' }]]),
    ...(user.role === 'admin'
      ? [[{ text: '👑 Админ: выдать подписку', callbackData: 'cmd:admin' }]]
      : []),
  ];

  return {
    store,
    actions: [makeMessageAction(text, buttons)],
  };
}

function handleAdminPanel(
  store: BotStoreData,
  now: Date,
  isEdit: boolean,
  noticeLine?: string,
): BotEngineResult {
  const nonAdmins = store.users
    .filter((u) => u.role !== 'admin')
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));

  const activeCount = nonAdmins.filter((u) => hasActiveSubscription(u, now)).length;
  const lines = [
    ...(noticeLine ? [noticeLine, '━━━━━━━━━━'] : []),
    '👑 Админ-панель выдачи подписок',
    '━━━━━━━━━━',
    `👥 Пользователей в базе: ${nonAdmins.length} (с подпиской: ${activeCount})`,
    'Нажмите на пользователя ниже, чтобы выдать подписку в 1 тап, или создайте одноразовый ключ.',
    '',
    'Также работают команды:',
    '/grant @username 7 — выдать на 7 дн.',
    '/grant 123456789 навсегда — по ID',
    '/genkey 30 1 — создать ключ',
  ];

  const userRows: BotInlineButton[][] = nonAdmins.slice(0, 8).map((u) => {
    const active = hasActiveSubscription(u, now);
    const rem = active ? `${getRemainingDays(u, now)} дн.` : 'нет';
    const icon = active ? '🟢' : '🔴';
    return [
      {
        text: `${icon} @${u.username} (${rem}) · ${u.telegramId}`,
        callbackData: `adm:user:${u.telegramId}`,
      },
    ];
  });

  const buttons: BotInlineButton[][] = [
    ...userRows,
    [
      { text: '🔑 Ключ 7 дн.', callbackData: 'adm:key:7' },
      { text: '🔑 Ключ 30 дн.', callbackData: 'adm:key:30' },
      { text: '🔑 Навсегда', callbackData: 'adm:key:3650' },
    ],
    [{ text: '🔄 Обновить список', callbackData: 'cmd:admin' }],
  ];

  const text = lines.join('\n');
  return {
    store,
    actions: [
      isEdit ? makeEditAction(text, buttons) : makeMessageAction(text, buttons),
    ],
  };
}

function handleAdminUserView(
  store: BotStoreData,
  targetId: string,
  now: Date,
  isEdit: boolean,
  noticeLine?: string,
): BotEngineResult {
  const target = store.users.find((u) => u.telegramId === targetId);
  if (!target) {
    return handleAdminPanel(store, now, isEdit, 'Пользователь не найден в базе.');
  }

  const active = hasActiveSubscription(target, now);
  const rem = getRemainingDays(target, now);
  const statusLine = active
    ? `🟢 Подписка: ${target.activePlanName || 'Активна'} (${rem} дн., до ${formatDateRu(target.subscriptionExpiresAt || '')})`
    : '🔴 Подписка: не активна';

  const text = [
    ...(noticeLine ? [noticeLine, '━━━━━━━━━━'] : []),
    `👤 Пользователь @${target.username}`,
    `🆔 ID: ${target.telegramId}`,
    statusLine,
    `🔎 Поисков: ${target.totalSearches} · ⭐ Потрачено: ${target.starsSpent}`,
    '',
    'Выберите срок подписки для выдачи:',
  ].join('\n');

  const buttons: BotInlineButton[][] = [
    [
      { text: '🎁 +1 дн.', callbackData: `adm:grant:${target.telegramId}:1` },
      { text: '🎁 +7 дн.', callbackData: `adm:grant:${target.telegramId}:7` },
    ],
    [
      { text: '🎁 +30 дн.', callbackData: `adm:grant:${target.telegramId}:30` },
      { text: '♾ Навсегда', callbackData: `adm:grant:${target.telegramId}:3650` },
    ],
    ...(active
      ? [
          [
            {
              text: '❌ Сбросить подписку',
              callbackData: `adm:revoke:${target.telegramId}`,
            },
          ],
        ]
      : []),
    [{ text: '⬅️ К списку пользователей', callbackData: 'cmd:admin' }],
  ];

  return {
    store,
    actions: [
      isEdit ? makeEditAction(text, buttons) : makeMessageAction(text, buttons),
    ],
  };
}

function handleReferral(
  store: BotStoreData,
  user: BotUser,
  botUsername?: string,
): BotEngineResult {
  const referralLink = buildReferralLink(user.telegramId, botUsername);
  const text = formatReferralText({
    referralLink,
    referralCount: user.referralCount || 0,
    referralDaysEarned: user.referralDaysEarned || 0,
    bonusDays: REFERRAL_BONUS_DAYS,
  });

  const shareText = `Ищу редкие и красивые юзернеймы в Telegram (5–8 букв) без Fragment! Заходи по ссылке:`;
  const buttons: BotInlineButton[][] = [
    ...(botUsername
      ? [
          [
            {
              text: '📤 Поделиться ссылкой',
              url: `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(shareText)}`,
            },
          ],
        ]
      : []),
    [
      { text: '👤 Профиль', callbackData: 'cmd:profile' },
      { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
    ],
  ];

  return {
    store,
    actions: [makeMessageAction(text, buttons)],
  };
}

function handleWatchlist(
  store: BotStoreData,
  user: BotUser,
  isEdit: boolean,
  noticeLine?: string,
): BotEngineResult {
  const list = (store.watchlist ?? []).filter(
    (w) => w.ownerTelegramId === user.telegramId,
  );
  const statusIcon = (s: WatchlistEntry['lastStatus']) => {
    if (s === 'free') return '🟢 Свободен!';
    if (s === 'fragment') return '🟣 Fragment';
    if (s === 'locked') return '⛔ Блок в ТГ';
    if (s === 'taken') return '🔴 Занят';
    return '⏳ Проверяется';
  };

  const lines = [
    ...(noticeLine ? [noticeLine, '━━━━━━━━━━'] : []),
    `🎯 Снайпер-вотчлист (${list.length}/25)`,
    '━━━━━━━━━━',
    ...(list.length === 0
      ? [
          'Пока пусто. Добавьте любой занятый юз (5–8 букв):',
          '/watch music — бот проверит его и пришлёт мгновенный пуш, если юз освободится или попадёт на Fragment!',
        ]
      : list.map(
          (w, idx) => `${idx + 1}. @${w.username} — ${statusIcon(w.lastStatus)}`,
        )),
  ];

  const buttons: BotInlineButton[][] = [
    ...(list.length > 0
      ? [[{ text: '🔄 Проверить все сейчас', callbackData: 'watch:check' }]]
      : []),
    ...list.slice(0, 6).map((w) => [
      {
        text: `🗑 Убрать @${w.username}`,
        callbackData: `unwatch:${w.username}`,
      },
    ]),
    [
      { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
      { text: '👤 Профиль', callbackData: 'cmd:profile' },
    ],
  ];

  const text = lines.join('\n');
  return {
    store,
    actions: [
      isEdit ? makeEditAction(text, buttons) : makeMessageAction(text, buttons),
    ],
  };
}

function handleExportPack(
  store: BotStoreData,
  user: BotUser,
  now: Date,
): BotEngineResult {
  const access = checkUserAccess(store, user, now);
  if (!access.allowed) {
    return denyWithPaywall(store, user, '/export', now);
  }
  const exp = buildExportPackContent(store, now);
  if (exp.count === 0) {
    return {
      store,
      actions: [
        makeMessageAction(
          'В базе пока нет свободных или сохранённых юзов для выгрузки. Сначала выполните /find.',
          [[{ text: '🔎 Найти юзы', callbackData: 'cmd:find' }]],
        ),
      ],
    };
  }
  const caption = `📄 Готово! Выгружено юзов: ${exp.count} (${exp.filename}).`;
  return {
    store,
    actions: [
      {
        type: 'send_document',
        filename: exp.filename,
        content: exp.content,
        caption,
        captionHtml: formatRichMessageHtml(caption),
        buttons: [
          [
            { text: '🔎 Найти ещё', callbackData: 'cmd:find' },
            { text: '🎯 Маски', callbackData: 'cmd:filters' },
          ],
        ],
      },
    ],
  };
}

function handleFilters(
  store: BotStoreData,
  user: BotUser,
  argText: string,
  isEdit: boolean,
): BotEngineResult {
  const pf = ensurePersonalFilter(user);
  if (argText) {
    const low = argText.trim().toLowerCase();
    if (low === 'reset' || low === 'сброс') {
      pf.minTon = null;
      pf.wordsOnly = null;
      pf.pattern = 'any';
      pf.lengthMode = 'any';
      pf.prefix = '';
      pf.mask = '';
      pf.notifyOnFind = true;
    } else if (low === '-' || low === 'clear' || low === 'нет') {
      pf.prefix = '';
      pf.mask = '';
    } else {
      const mask = normalizeFilterMask(low);
      if (mask) {
        pf.mask = mask;
      } else {
        const pref = normalizeFilterPrefix(low);
        if (pref) {
          pf.prefix = pref;
        }
      }
    }
    user.personalFilter = pf;
  }

  const eff = getEffectiveFilter(store.settings, pf);
  const hasPersonalOverride =
    pf.minTon !== null ||
    pf.wordsOnly !== null ||
    pf.pattern !== 'any' ||
    (pf.lengthMode && pf.lengthMode !== 'any') ||
    Boolean(pf.prefix) ||
    Boolean(pf.mask);

  const text = formatFiltersText({
    ...eff,
    hasPersonalOverride,
  });
  const buttons = buildPersonalFiltersButtons(store, user);
  return {
    store,
    actions: [isEdit ? makeEditAction(text, buttons) : makeMessageAction(text, buttons)],
  };
}

function handleActivate(
  store: BotStoreData,
  user: BotUser,
  rawCode: string,
  now: Date,
): BotEngineResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return {
      store,
      actions: [
        makeMessageAction('Укажите ключ после команды: /activate КЛЮЧ'),
      ],
    };
  }

  const key = store.keys.find((k) => k.code.toUpperCase() === code);
  if (!key || !key.active || key.usedCount >= key.maxUses) {
    return {
      store,
      actions: [
        makeMessageAction('Ключ не найден или уже исчерпан. Проверьте код.'),
      ],
    };
  }

  if (key.redeemedBy.includes(user.telegramId)) {
    return {
      store,
      actions: [
        makeMessageAction('Вы уже активировали этот ключ ранее.'),
      ],
    };
  }

  key.usedCount += 1;
  key.redeemedBy.push(user.telegramId);
  if (key.usedCount >= key.maxUses) {
    key.active = false;
  }

  const granted = grantSubscription(
    store,
    user.telegramId,
    key.tariffName,
    key.durationDays,
    0,
    now,
  );

  const expiry = granted.user?.subscriptionExpiresAt
    ? formatDateRu(granted.user.subscriptionExpiresAt)
    : 'активна';

  return {
    store: granted.store,
    actions: [
      makeMessageAction(
        `${store.settings.texts.activated}\n━━━━━━━━━━\nТариф: ${key.tariffName}\nДействует до: ${expiry}`,
      ),
    ],
  };
}

function handleFind(
  store: BotStoreData,
  user: BotUser,
  query: string,
  now: Date,
): BotEngineResult {
  const access = checkUserAccess(store, user, now);
  if (!access.allowed) {
    return denyWithPaywall(store, user, query ? `/find ${query}` : '/find', now);
  }

  if (access.accessType === 'free_trial') {
    user.freeSearchesLeft -= 1;
  }
  user.totalSearches += 1;

  const eff = getEffectiveFilter(store.settings, user.personalFilter);
  const searchingText = store.settings.texts.searching;
  const missText = store.settings.texts.notFound;
  const missButtons: BotInlineButton[][] = [
    [
      { text: '🔄 Искать ещё', callbackData: 'cmd:find' },
      { text: '🎭 Маски', callbackData: 'cmd:filters' },
    ],
    [{ text: '📄 Экспорт .txt', callbackData: 'cmd:export' }],
  ];

  // If no query arg: run live 5–8 letter Gem Hunter batch (Fragment + t.me)
  if (!query) {
    const lenDesc =
      eff.lengthMode === '5'
        ? '5 букв'
        : eff.lengthMode === '6'
          ? '6 букв'
          : eff.lengthMode === '7_8'
            ? '7–8 букв'
            : '5–8 букв';
    store.logs.unshift({
      id: `log_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
      telegramId: user.telegramId,
      username: user.username,
      query: eff.mask ? `/find (${eff.mask})` : `/find (пачка ${lenDesc})`,
      foundCount: 0,
      accessType: access.accessType,
      timestamp: now.toISOString(),
    });
    store.logs = store.logs.slice(0, 100);

    return {
      store,
      actions: [
        {
          type: 'run_live_find',
          searchingText,
          searchingHtml: toBoldItalicHtml(searchingText),
          missText,
          missHtml: toBoldItalicHtml(missText),
          minTon: eff.minTon,
          wordsOnly: eff.wordsOnly,
          pattern: eff.pattern,
          lengthMode: eff.lengthMode,
          prefix: eff.prefix,
          mask: eff.mask,
          missButtons,
        },
      ],
    };
  }

  // Query supplied: search pack + free checks
  const matches = searchPack(store.pack, query, {
    minTon: eff.minTon,
    wordsOnly: eff.wordsOnly,
    pattern: eff.pattern,
    lengthMode: eff.lengthMode,
    prefix: eff.prefix,
    mask: eff.mask,
  });

  const matchingFreeChecks = store.checks.filter(
    (c) =>
      c.status === 'free' &&
      !c.skipped &&
      c.estimateTon >= eff.minTon &&
      (!eff.wordsOnly || c.isWord) &&
      (eff.pattern === 'any' || matchesPattern(c.username, eff.pattern)) &&
      (eff.mask ? matchesMask(c.username, eff.mask) : matchesLengthMode(c.username, eff.lengthMode)) &&
      (!eff.prefix || c.username.startsWith(eff.prefix)) &&
      c.username.includes(normalizeUsername(query)) &&
      !matches.some((m) => m.username === c.username),
  );

  const totalMatches = matches.length + matchingFreeChecks.length;

  store.logs.unshift({
    id: `log_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    telegramId: user.telegramId,
    username: user.username,
    query,
    foundCount: totalMatches,
    accessType: access.accessType,
    timestamp: now.toISOString(),
  });
  store.logs = store.logs.slice(0, 100);

  const cards: GemCardPayload[] = [
    ...matches
      .filter((m) => isValidUsername(m.username))
      .slice(0, 5)
      .map((m) => {
        const cardText = formatGemCardText({
          username: m.username,
          ton: m.estimateTon ?? eff.minTon,
          isWord: false,
          status: 'free',
          confirmed: false,
          note: m.note,
        });
        return {
          username: m.username,
          ton: m.estimateTon ?? eff.minTon,
          isWord: false,
          confirmed: false,
          note: m.note,
          text: cardText,
          html: formatRichMessageHtml(cardText),
          buttons: buildGemButtons(m.username),
        };
      }),
    ...matchingFreeChecks.slice(0, 5).map((c) => {
      const cardText = formatGemCardText({
        username: c.username,
        ton: c.estimateTon,
        isWord: c.isWord,
        status: 'free',
        confirmed: c.confirmed,
        note: c.note,
      });
      return {
        username: c.username,
        ton: c.estimateTon,
        isWord: c.isWord,
        confirmed: c.confirmed,
        note: c.note,
        text: cardText,
        html: formatRichMessageHtml(cardText),
        buttons: buildGemButtons(c.username),
      };
    }),
  ];

  const resultText =
    totalMatches > 0
      ? matches.length > 0
        ? formatPackResultsText(store.settings.texts.foundHeader, matches)
        : cards.map((c) => c.text).join('\n\n')
      : missText;

  return {
    store,
    actions: [
      {
        type: 'send_searching_then_resolve',
        searchingText,
        searchingHtml: toBoldItalicHtml(searchingText),
        delayMs: store.settings.simulatedSearchDelayMs,
        onMatch: 'delete_and_send',
        onMiss: 'edit_message',
        found: totalMatches > 0,
        resultText,
        resultHtml: formatRichMessageHtml(resultText),
        cards: cards.length > 0 ? cards : undefined,
        missText,
        missHtml: toBoldItalicHtml(missText),
        missButtons,
        parseMode: 'HTML',
      },
    ],
  };
}
