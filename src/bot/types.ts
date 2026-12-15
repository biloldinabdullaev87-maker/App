export interface PackEntry {
  id: string;
  username: string;
  displayValue: string;
  category: string;
  note: string;
  estimateTon?: number | null;
  link?: string;
  createdAt: string;
}

export interface AiUsernameValuation {
  username: string;
  ton: number;
  category: string;
  readability: string;
  lengthAnalysis: string;
  summary: string;
  verdict?: string;
  evaluatedAt: string;
  cached?: boolean;
}

export interface UsernameCheckRecord {
  username: string;
  estimateTon: number;
  isWord: boolean;
  status: 'free' | 'taken' | 'fragment' | 'locked';
  confirmed: boolean;
  skipped: boolean;
  note: string;
  fragmentPriceTon?: number | null;
  checkedAt: string;
  aiValuation?: AiUsernameValuation;
}

export interface SavedUsernameRecord {
  username: string;
  channelId: string;
  link: string;
  estimateTon: number | null;
  savedByTelegramId: string;
  createdAt: string;
}

export interface ProcessedUpdateRecord {
  id: number;
  createdAt: string;
}

export interface TariffPlan {
  id: string;
  name: string;
  audience: string;
  durationDays: number;
  starsPrice: number;
  rubPrice: number;
  usdtPrice?: number;
  maxSearchesPerDay: number | null;
  active: boolean;
}

export interface AccessKey {
  id: string;
  code: string;
  tariffId: string;
  tariffName: string;
  durationDays: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdAt: string;
  redeemedBy: string[];
}

export type BotLang = 'ru' | 'en';

export type UsernamePattern =
  | 'any'
  | 'palindrome'
  | 'cvcvc'
  | 'rare_free'
  | 'doubles';

export type UsernameLengthMode = 'any' | '5' | '6' | '7_8';

export interface PersonalFilterConfig {
  minTon: number | null;
  wordsOnly: boolean | null;
  pattern: UsernamePattern;
  lengthMode?: UsernameLengthMode;
  prefix: string;
  mask?: string;
  notifyOnFind: boolean;
  lang?: BotLang;
}

export interface FragmentPricePoint {
  priceTon: number;
  status: 'fragment' | 'taken' | 'free' | 'locked' | 'unknown';
  recordedAt: string;
}

export interface FragmentBidAlert {
  id: string;
  username: string;
  previousPriceTon: number;
  currentPriceTon: number;
  dropPercent: number;
  similarTo?: string | null;
  recordedAt: string;
}

export interface WatchlistEntry {
  id: string;
  username: string;
  ownerTelegramId: string;
  lastStatus: 'free' | 'taken' | 'fragment' | 'locked' | 'unknown';
  lastPriceTon?: number | null;
  minPriceTon?: number | null;
  priceHistory?: FragmentPricePoint[];
  lastCheckedAt: string | null;
  notifiedAt: string | null;
  createdAt: string;
}

export interface CryptoInvoiceRecord {
  invoiceId: string;
  telegramId: string;
  tariffId: string;
  amountUsdt: number;
  payUrl: string;
  status: 'active' | 'paid' | 'expired';
  createdAt: string;
  paidAt?: string | null;
  isSimulated?: boolean;
}

export type BroadcastAudience = 'all' | 'subscribed' | 'unsubscribed';

export interface UserAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt?: string | null;
}

export interface UserTransaction {
  id: string;
  title: string;
  amount: string;
  date: string;
  status: 'success' | 'pending' | 'failed';
}

export interface BotUser {
  telegramId: string;
  username: string;
  firstName: string;
  role: 'user' | 'admin';
  lang?: BotLang;
  subscriptionExpiresAt: string | null;
  activePlanName: string | null;
  freeSearchesLeft: number;
  trialClaimed?: boolean;
  totalSearches: number;
  starsSpent: number;
  joinedAt: string;
  lastActiveAt: string;
  blocked: boolean;
  referredBy?: string | null;
  referralRewarded?: boolean;
  referralCount?: number;
  referralDaysEarned?: number;
  personalFilter?: PersonalFilterConfig;
  renewalReminderSentForExpiry?: string | null;
  dailyChecksCount?: number;
  dailyChecksResetAt?: string;
  lastMenuMessageId?: number | null;
  xp?: number;
  level?: number;
  achievements?: UserAchievement[];
}

export interface SearchLog {
  id: string;
  telegramId: string;
  username: string;
  query: string;
  foundCount: number;
  accessType: 'paid' | 'free_trial' | 'admin' | 'denied';
  timestamp: string;
}

export interface BotTexts {
  welcome: string;
  searching: string;
  notFound: string;
  foundHeader: string;
  paywall: string;
  help: string;
  activated: string;
}

export interface BotSettings {
  botName: string;
  paywallEnabled: boolean;
  freeTrialSearches: number;
  autoTrialHours?: number;
  aiChatEnabled?: boolean;
  aiReplyInGroups?: boolean;
  simulatedSearchDelayMs: number;
  minTon: number;
  wordsOnly: boolean;
  autoEnabled: boolean;
  autoIntervalMinutes: number;
  miniAppUrl?: string;
  texts: BotTexts;
}

export interface BotStoreData {
  settings: BotSettings;
  pack: PackEntry[];
  checks: UsernameCheckRecord[];
  saved: SavedUsernameRecord[];
  processedUpdates: ProcessedUpdateRecord[];
  tariffs: TariffPlan[];
  keys: AccessKey[];
  users: BotUser[];
  logs: SearchLog[];
  watchlist?: WatchlistEntry[];
  cryptoInvoices?: CryptoInvoiceRecord[];
  fragmentPriceHistory?: Record<string, FragmentPricePoint[]>;
  fragmentAlerts?: FragmentBidAlert[];
  aiValuations?: Record<string, AiUsernameValuation>;
}

export interface BotInlineButton {
  text: string;
  callbackData?: string;
  url?: string;
  webAppUrl?: string;
}

export interface BotIncomingInput {
  telegramId: string;
  username: string;
  firstName: string;
  languageCode?: string;
  text?: string;
  callbackData?: string;
  adminIds?: string[];
  miniAppUrl?: string;
  botUsername?: string;
  autoPromoteFirstRealUser?: boolean;
}

export interface GemCardPayload {
  username: string;
  ton: number;
  isWord: boolean;
  confirmed: boolean;
  note: string;
  text: string;
  html: string;
  buttons: BotInlineButton[][];
}

export type BotAction =
  | {
      type: 'send_message';
      text: string;
      html: string;
      parseMode: 'HTML';
      buttons?: BotInlineButton[][];
    }
  | {
      type: 'edit_message';
      text: string;
      html: string;
      parseMode: 'HTML';
      buttons?: BotInlineButton[][];
    }
  | {
      type: 'notify_user';
      telegramId: string;
      text: string;
      html: string;
      buttons?: BotInlineButton[][];
    }
  | {
      type: 'send_searching_then_resolve';
      searchingText: string;
      searchingHtml: string;
      delayMs: number;
      onMatch: 'delete_and_send';
      onMiss: 'edit_message';
      found: boolean;
      resultText: string;
      resultHtml: string;
      cards?: GemCardPayload[];
      missText: string;
      missHtml: string;
      missButtons?: BotInlineButton[][];
      parseMode: 'HTML';
    }
  | {
      type: 'run_live_find';
      searchingText: string;
      searchingHtml: string;
      missText: string;
      missHtml: string;
      minTon: number;
      wordsOnly: boolean;
      pattern?: UsernamePattern;
      lengthMode?: UsernameLengthMode;
      prefix?: string;
      mask?: string;
      missButtons: BotInlineButton[][];
    }
  | {
      type: 'run_live_check';
      username: string;
      checkingText: string;
      checkingHtml: string;
      remainingChecks?: number;
      maxDailyChecks?: number;
    }
  | {
      type: 'watch_check_now';
      username?: string;
    }
  | {
      type: 'save_username';
      username: string;
      editMessage: boolean;
    }
  | {
      type: 'send_document';
      filename: string;
      content: string;
      caption: string;
      captionHtml: string;
      buttons?: BotInlineButton[][];
    }
  | {
      type: 'send_invoice';
      tariff: TariffPlan;
      title: string;
      description: string;
      amountStars: number;
      payload: string;
      fallbackHtml: string;
    }
  | {
      type: 'create_crypto_invoice';
      tariff: TariffPlan;
      amountUsdt: number;
      fallbackText: string;
      fallbackHtml: string;
    }
  | {
      type: 'check_crypto_invoice';
      invoiceId: string;
    }
  | {
      type: 'ai_chat_reply';
      userText: string;
      username?: string;
    };

export interface BotEngineResult {
  store: BotStoreData;
  actions: BotAction[];
}
