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
import {
  computeRetryBackoffMs,
  isRetryableHttpStatus,
  SmartTtlCache,
} from './utils/reliability';
import { recordAppError, recordAppTiming } from './utils/telemetry';

export interface TelegramStatus {
  tokenConfigured: boolean;
  botUsername: string | null;
  mode: 'polling' | 'webhook' | 'standby';
  webhookUrl: string;
  miniAppUrl: string;
  miniAppPublic?: boolean;
  isPrivateDevUrl?: boolean;
  suggestedMiniAppUrl?: string;
  lastError: string | null;
}

export interface BotStateResponse {
  store: BotStoreData;
  status: TelegramStatus;
}

export class ApiError extends Error {
  readonly status: number;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly isRetryable: boolean;

  constructor(
    message: string,
    opts?: {
      status?: number;
      isNetworkError?: boolean;
      isTimeout?: boolean;
      isRetryable?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts?.status ?? 0;
    this.isNetworkError = Boolean(opts?.isNetworkError);
    this.isTimeout = Boolean(opts?.isTimeout);
    this.isRetryable = Boolean(opts?.isRetryable);
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.message === 'Aborted')
  );
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim()) return err;
  return fallback;
}

const apiCache = new SmartTtlCache<unknown>({ maxEntries: 150 });
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  apiCache.clear();
}

export function invalidateStateCaches(): void {
  apiCache.invalidatePrefix('state:');
  apiCache.invalidatePrefix('check:');
}

function getTimeoutForUrl(url: string): number {
  if (
    url.includes('/find') ||
    url.includes('/live-find') ||
    url.includes('/watch/check') ||
    url.includes('/watchlist/check') ||
    url.includes('/broadcast')
  ) {
    return 26_000;
  }
  return 12_000;
}

async function fetchWithTimeout(
  url: string,
  options?: RequestInit,
  timeoutMs = getTimeoutForUrl(url),
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = options?.signal;
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
      signal: controller.signal,
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (timedOut) {
      throw new ApiError('Сервер не ответил вовремя (превышен таймаут). Проверьте соединение.', {
        status: 408,
        isTimeout: true,
        isRetryable: true,
      });
    }
    throw new ApiError('Ошибка сети: не удалось связаться с сервером.', {
      status: 0,
      isNetworkError: true,
      isRetryable: true,
    });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  if (!text) {
    return {} as T & { error?: string };
  }
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    throw new ApiError(
      res.ok
        ? 'Некорректный формат ответа от сервера'
        : `Ошибка сервера (${res.status})`,
      {
        status: res.status,
        isRetryable: isRetryableHttpStatus(res.status),
      },
    );
  }
}

async function requestJson<T>(
  url: string,
  options?: RequestInit & { maxRetries?: number; timeoutMs?: number },
): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const maxRetries = isIdempotentGet ? (options?.maxRetries ?? 2) : 0;
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  let attempt = 0;
  while (true) {
    try {
      const res = await fetchWithTimeout(url, options, options?.timeoutMs);
      const data = await parseJsonSafe<T>(res);

      if (!res.ok) {
        const retryable = isRetryableHttpStatus(res.status);
        const apiErr = new ApiError(
          data.error || `Ошибка запроса к серверу (${res.status})`,
          {
            status: res.status,
            isRetryable: retryable,
          },
        );
        if (retryable && attempt < maxRetries && !options?.signal?.aborted) {
          const waitMs = computeRetryBackoffMs(attempt);
          attempt += 1;
          await new Promise((resolve) => window.setTimeout(resolve, waitMs));
          continue;
        }
        if (res.status >= 500) {
          recordAppError({
            source: 'api.response',
            message: `${method} ${url} -> ${res.status}`,
            detail: apiErr.message,
          });
        }
        throw apiErr;
      }

      if (!isIdempotentGet) {
        invalidateStateCaches();
      }

      const elapsed =
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      recordAppTiming(`api:${method}:${url.split('?')[0]}`, elapsed, 1500);

      return data;
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      const isRetryable =
        err instanceof ApiError ? err.isRetryable : false;
      if (isRetryable && attempt < maxRetries && !options?.signal?.aborted) {
        const waitMs = computeRetryBackoffMs(attempt);
        attempt += 1;
        await new Promise((resolve) => window.setTimeout(resolve, waitMs));
        continue;
      }
      if (err instanceof ApiError && (err.isNetworkError || err.isTimeout)) {
        recordAppError({
          source: 'api.network',
          message: `${method} ${url}: ${err.message}`,
        });
      }
      throw err;
    }
  }
}

export async function fetchBotState(opts?: {
  force?: boolean;
  signal?: AbortSignal;
}): Promise<BotStateResponse> {
  const cacheKey = 'state:bot';
  if (!opts?.force) {
    const cached = apiCache.get(cacheKey);
    if (cached.hit) {
      return cached.value as BotStateResponse;
    }
  }
  const dedupeKey = cacheKey;
  if (!opts?.signal) {
    const active = inFlightGets.get(dedupeKey);
    if (active) return active as Promise<BotStateResponse>;
  }

  const promise = requestJson<BotStateResponse>('/api/bot/state', {
    signal: opts?.signal,
  }).then((res) => {
    apiCache.set(cacheKey, res, 5000);
    return res;
  });

  if (!opts?.signal) {
    inFlightGets.set(dedupeKey, promise);
    promise.finally(() => inFlightGets.delete(dedupeKey)).catch(() => {});
  }
  return promise;
}

export function updateBotSettings(
  settings: Partial<BotStoreData['settings']>,
): Promise<{ store: BotStoreData; status?: TelegramStatus }> {
  return requestJson<{ store: BotStoreData; status?: TelegramStatus }>('/api/bot/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  }).then((res) => {
    invalidateStateCaches();
    return res;
  });
}

export function probeMiniAppUrl(candidateUrl?: string): Promise<{
  ok: boolean;
  reachable: boolean;
  miniAppUrl: string;
  reason?: string;
  store: BotStoreData;
  status: TelegramStatus;
}> {
  return requestJson<{
    ok: boolean;
    reachable: boolean;
    miniAppUrl: string;
    reason?: string;
    store: BotStoreData;
    status: TelegramStatus;
  }>('/api/bot/miniapp/probe', {
    method: 'POST',
    body: JSON.stringify({ candidateUrl: candidateUrl || undefined }),
  }).then((res) => {
    invalidateStateCaches();
    return res;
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

function miniAppPersonaKey(initData?: string, previewUserId?: string): string {
  if (initData) return `tg:${initData.slice(0, 24)}`;
  return `preview:${previewUserId || 'default'}`;
}

export async function fetchMiniAppState(
  initData?: string,
  previewUserId?: string,
  opts?: { force?: boolean; signal?: AbortSignal },
): Promise<MiniAppState> {
  const personaKey = miniAppPersonaKey(initData, previewUserId);
  const cacheKey = `state:miniapp:${personaKey}`;

  if (!opts?.force) {
    const cached = apiCache.get(cacheKey);
    if (cached.hit) {
      return cached.value as MiniAppState;
    }
  }

  if (!opts?.signal) {
    const active = inFlightGets.get(cacheKey);
    if (active) return active as Promise<MiniAppState>;
  }

  const promise = requestJson<MiniAppState>('/api/miniapp/state', {
    headers: miniAppHeaders(initData, previewUserId),
    signal: opts?.signal,
  }).then((res) => {
    apiCache.set(cacheKey, res, 5000);
    return res;
  });

  if (!opts?.signal) {
    inFlightGets.set(cacheKey, promise);
    promise.finally(() => inFlightGets.delete(cacheKey)).catch(() => {});
  }
  return promise;
}

export function runMiniAppFind(
  initData?: string,
  previewUserId?: string,
  opts?: { signal?: AbortSignal },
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
    signal: opts?.signal,
  });
}

export interface MiniAppCheckResponse {
  state: MiniAppState;
  result: {
    username: string;
    ton: number;
    isWord: boolean;
    status: 'free' | 'taken' | 'fragment' | 'locked';
    confirmed: boolean;
    note: string;
  };
}

export async function runMiniAppCheck(
  username: string,
  initData?: string,
  previewUserId?: string,
  opts?: { signal?: AbortSignal; force?: boolean },
): Promise<MiniAppCheckResponse> {
  const cleanName = username.trim().replace(/^@+/, '').toLowerCase();
  const cacheKey = `check:${miniAppPersonaKey(initData, previewUserId)}:${cleanName}`;
  if (!opts?.force) {
    const cached = apiCache.get(cacheKey);
    if (cached.hit) {
      return cached.value as MiniAppCheckResponse;
    }
  }
  const res = await requestJson<MiniAppCheckResponse>('/api/miniapp/check', {
    method: 'POST',
    headers: miniAppHeaders(initData, previewUserId),
    body: JSON.stringify({ username: cleanName }),
    signal: opts?.signal,
  });
  apiCache.set(cacheKey, res, 35_000);
  return res;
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

