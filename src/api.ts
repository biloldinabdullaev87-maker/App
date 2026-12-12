import type {
  BotAction,
  BotLang,
  BotStoreData,
  BroadcastAudience,
  CryptoInvoiceRecord,
  FragmentBidAlert,
  FragmentPricePoint,
  GemCardPayload,
  BotInlineButton,
  PersonalFilterConfig,
  TariffPlan,
  UsernameLengthMode,
  UsernamePattern,
  WatchlistEntry,
} from './bot/types';

export interface TelegramStatus {
  tokenConfigured: boolean;
  botUsername: string | null;
  mode: 'polling' | 'webhook' | 'standby';
  webhookUrl: string;
  miniAppUrl: string;
  miniAppPublic?: boolean;
  isPrivateDevUrl?: boolean;
  lastError: string | null;
}

export interface BotStateResponse {
  store: BotStoreData;
  status: TelegramStatus;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Ошибка запроса к серверу');
  }
  return data;
}

export function fetchBotState(): Promise<BotStateResponse> {
  return requestJson<BotStateResponse>('/api/bot/state');
}

export function updateBotSettings(
  settings: Partial<BotStoreData['settings']>,
): Promise<{ store: BotStoreData; status?: TelegramStatus }> {
  return requestJson('/api/bot/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
}

export function addPackEntry(payload: {
  username: string;
  category: string;
  note: string;
  estimateTon?: number | null;
}): Promise<{ store: BotStoreData }> {
  return requestJson('/api/pack/add', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function importPackBulk(payload: {
  rawText: string;
  defaultCategory: string;
}): Promise<{
  store: BotStoreData;
  addedCount: number;
  skippedDuplicates: number;
}> {
  return requestJson('/api/pack/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deletePackEntry(id: string): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/pack/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function skipUsernameCheck(
  username: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/checks/${encodeURIComponent(username)}/skip`, {
    method: 'POST',
  });
}

export function lockUsernameCheck(
  username: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/checks/${encodeURIComponent(username)}/lock`, {
    method: 'POST',
  });
}

export function deleteSavedUsername(
  username: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/saved/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  });
}

export function saveTariff(
  tariff: Partial<TariffPlan>,
): Promise<{ store: BotStoreData }> {
  return requestJson('/api/tariffs', {
    method: 'POST',
    body: JSON.stringify(tariff),
  });
}

export function deleteTariff(id: string): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/tariffs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function generateAccessKey(payload: {
  tariffId?: string;
  durationDays?: number;
  tariffName?: string;
  maxUses: number;
  customCode?: string;
}): Promise<{ store: BotStoreData }> {
  return requestJson('/api/keys/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleAccessKey(id: string): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/keys/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
  });
}

export function deleteAccessKey(id: string): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/keys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function grantUserAccess(
  telegramId: string,
  days: number,
  planName?: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/users/${encodeURIComponent(telegramId)}/grant`, {
    method: 'POST',
    body: JSON.stringify({ days, planName }),
  });
}

export function grantFreeUserAccess(
  target: string,
  days: number,
  planName?: string,
): Promise<{ store: BotStoreData }> {
  return requestJson('/api/users/grant-free', {
    method: 'POST',
    body: JSON.stringify({ target, days, planName }),
  });
}

export function revokeUserAccess(
  telegramId: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/users/${encodeURIComponent(telegramId)}/revoke`, {
    method: 'POST',
  });
}

export function updateUserRole(
  telegramId: string,
  patch: { role?: 'user' | 'admin'; blocked?: boolean },
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/users/${encodeURIComponent(telegramId)}/role`, {
    method: 'POST',
    body: JSON.stringify(patch),
  });
}

export function sendSimulatorInput(payload: {
  telegramId: string;
  username: string;
  firstName: string;
  text?: string;
  callbackData?: string;
  simulatePaymentTariffId?: string;
}): Promise<{ store: BotStoreData; actions: BotAction[] }> {
  return requestJson('/api/simulator/message', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendBroadcast(payload: {
  message: string;
  audience: BroadcastAudience;
  includeFindButton?: boolean;
  includeBuyButton?: boolean;
}): Promise<{
  ok: boolean;
  targetCount: number;
  sentCount: number;
  skippedDemoCount: number;
}> {
  return requestJson('/api/broadcast', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runLiveSimulatorFind(payload: {
  minTon: number;
  wordsOnly: boolean;
  pattern?: UsernamePattern;
  lengthMode?: UsernameLengthMode;
  prefix?: string;
  mask?: string;
}): Promise<{
  store: BotStoreData;
  checked: number;
  warning: string | null;
  cards: GemCardPayload[];
}> {
  return requestJson('/api/simulator/live-find', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runLiveSimulatorCheck(
  username: string,
): Promise<{
  store: BotStoreData;
  text: string;
  html: string;
  buttons?: BotInlineButton[][];
}> {
  return requestJson('/api/simulator/live-check', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export interface FragmentTrackerItem {
  username: string;
  currentPriceTon: number | null;
  previousPriceTon: number | null;
  minPriceTon: number | null;
  dropPercent: number;
  status: string;
  history: FragmentPricePoint[];
  similarHandles: string[];
}

export interface MiniAppState {
  botName: string;
  botUsername?: string;
  verifiedTelegram: boolean;
  user: {
    telegramId: string;
    username: string;
    firstName: string;
    role: 'user' | 'admin';
    lang?: BotLang;
    activeSubscription: boolean;
    remainingDays: number;
    subscriptionExpiresAt: string | null;
    activePlanName: string | null;
    freeSearchesLeft: number;
    totalSearches: number;
    xp?: number;
    level?: number;
    achievements?: { id: string; title: string; description: string; unlocked: boolean }[];
  };
  transactions?: { id: string; title: string; amount: string; date: string; status: 'success' | 'pending' | 'failed' }[];
  personalFilter: PersonalFilterConfig;
  effectiveFilter: {
    minTon: number;
    wordsOnly: boolean;
    pattern: UsernamePattern;
    lengthMode?: UsernameLengthMode;
    prefix: string;
    mask?: string;
    notifyOnFind: boolean;
  };
  watchlist: WatchlistEntry[];
  fragmentTracker?: FragmentTrackerItem[];
  fragmentAlerts?: FragmentBidAlert[];
  leaderboard?: {
    telegramId: string;
    username: string;
    firstName: string;
    xp: number;
    level: number;
    searches: number;
  }[];
  referral: {
    link: string;
    count: number;
    daysEarned: number;
    bonusDays: number;
  };
  previewUsers: {
    telegramId: string;
    username: string;
    role: 'user' | 'admin';
    activeSubscription: boolean;
  }[];
  adminUsers?: {
    telegramId: string;
    username: string;
    role: 'user' | 'admin';
    activeSubscription: boolean;
    remainingDays: number;
    activePlanName: string | null;
  }[];
  settings: {
    minTon: number;
    wordsOnly: boolean;
    paywallEnabled: boolean;
    autoTrialHours?: number;
    freeTrialSearches?: number;
  };
  tariff: TariffPlan | null;
  tariffs: TariffPlan[];
  freeGems: {
    username: string;
    estimateTon: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    confirmed: boolean;
    skipped: boolean;
    note: string;
    checkedAt: string;
  }[];
  saved: {
    username: string;
    link: string;
    estimateTon: number | null;
    createdAt: string;
  }[];
}

function miniAppHeaders(initData?: string, previewUserId?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (initData) headers['x-telegram-init-data'] = initData;
  if (previewUserId) headers['x-preview-user-id'] = previewUserId;
  return headers;
}

export function fetchMiniAppState(
  initData?: string,
  previewUserId?: string,
): Promise<MiniAppState> {
  return requestJson('/api/miniapp/state', {
    headers: miniAppHeaders(initData, previewUserId),
  });
}

export function runMiniAppFind(
  initData?: string,
  previewUserId?: string,
): Promise<{
  state: MiniAppState;
  checked: number;
  warning: string | null;
  found: {
    username: string;
    ton: number;
    isWord: boolean;
    confirmed: boolean;
    note: string;
  }[];
}> {
  return requestJson('/api/miniapp/find', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({}),
  });
}

export function runMiniAppCheck(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{
  state: MiniAppState;
    result: {
      username: string;
      ton: number;
      isWord: boolean;
      status: 'free' | 'taken' | 'fragment' | 'locked';
      confirmed: boolean;
      note: string;
    };
  }> {
  return requestJson('/api/miniapp/check', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function saveMiniAppUsername(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ state: MiniAppState; alreadySaved: boolean }> {
  return requestJson('/api/miniapp/save', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function skipMiniAppUsername(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ state: MiniAppState }> {
  return requestJson('/api/miniapp/skip', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function lockMiniAppUsername(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ state: MiniAppState }> {
  return requestJson('/api/miniapp/lock', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function activateMiniAppKey(
  code: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; message: string; state: MiniAppState }> {
  return requestJson('/api/miniapp/activate', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ code }),
  });
}

export function requestMiniAppInvoice(
  simulatePreview: boolean,
  initData?: string,
  previewUserId?: string,
  tariffId?: string,
): Promise<{
  invoiceLink?: string;
  previewMode?: boolean;
  previewPaid?: boolean;
  state?: MiniAppState;
  tariff?: TariffPlan;
}> {
  return requestJson('/api/miniapp/invoice', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ simulatePreview, tariffId }),
  });
}

export function grantMiniAppAdminSubscription(
  payload: { target: string; days: number; planName?: string },
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; message: string; state: MiniAppState }> {
  return requestJson('/api/miniapp/admin/grant', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify(payload),
  });
}

export function revokeMiniAppAdminSubscription(
  telegramId: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; state: MiniAppState }> {
  return requestJson('/api/miniapp/admin/revoke', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ telegramId }),
  });
}

export function generateMiniAppAdminKey(
  payload: { durationDays: number; maxUses?: number; tariffName?: string },
  initData?: string,
  previewUserId?: string,
): Promise<{
  ok: boolean;
  key: { code: string; tariffName: string; durationDays: number };
  message: string;
  state: MiniAppState;
}> {
  return requestJson('/api/miniapp/admin/genkey', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify(payload),
  });
}

export function updateMiniAppFilters(
  payload: Partial<PersonalFilterConfig> & { reset?: boolean },
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; state: MiniAppState }> {
  return requestJson('/api/miniapp/filters', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify(payload),
  });
}

export function sendMiniAppAdminBroadcast(
  payload: { message: string; audience: BroadcastAudience },
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; targetCount: number; sentCount: number; message: string }> {
  return requestJson('/api/miniapp/admin/broadcast', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify(payload),
  });
}

export function addMiniAppWatch(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; alreadyExists: boolean; state: MiniAppState }> {
  return requestJson('/api/miniapp/watch', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function removeMiniAppWatch(
  username: string,
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; removed: boolean; state: MiniAppState }> {
  return requestJson('/api/miniapp/unwatch', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username }),
  });
}

export function checkMiniAppWatch(
  initData?: string,
  previewUserId?: string,
): Promise<{
  ok: boolean;
  checkedCount: number;
  alertsCount: number;
  state: MiniAppState;
}> {
  return requestJson('/api/miniapp/watch/check', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({}),
  });
}

export function requestMiniAppCryptoInvoice(
  tariffId: string | undefined,
  simulatePaid: boolean,
  initData?: string,
  previewUserId?: string,
): Promise<{
  ok: boolean;
  paid: boolean;
  previewMode: boolean;
  invoice: CryptoInvoiceRecord;
  tariff: TariffPlan;
  state?: MiniAppState;
}> {
  return requestJson('/api/miniapp/crypto-invoice', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ tariffId, simulatePaid }),
  });
}

export function checkMiniAppCryptoInvoice(
  invoiceId: string,
  forceSimulatedPaid = false,
  initData?: string,
  previewUserId?: string,
): Promise<{ ok: boolean; status: string; state: MiniAppState }> {
  return requestJson('/api/miniapp/crypto-check', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ invoiceId, forceSimulatedPaid }),
  });
}

export function addPanelWatchlist(
  username: string,
): Promise<{ store: BotStoreData; entry: WatchlistEntry }> {
  return requestJson('/api/watchlist', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export function removePanelWatchlist(
  username: string,
): Promise<{ store: BotStoreData }> {
  return requestJson(`/api/watchlist/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  });
}

export function checkPanelWatchlist(): Promise<{
  store: BotStoreData;
  checkedCount: number;
  alertsCount: number;
}> {
  return requestJson('/api/watchlist/check', {
    method: 'POST',
  });
}
