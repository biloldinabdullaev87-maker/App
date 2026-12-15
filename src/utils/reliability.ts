export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

/**
 * Bounded TTL cache with prefix invalidation and pluggable clock for deterministic unit tests.
 */
export class SmartTtlCache<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options?: { maxEntries?: number; now?: () => number }) {
    this.maxEntries = Math.max(10, options?.maxEntries ?? 120);
    this.now = options?.now ?? (() => Date.now());
  }

  get(key: string): { hit: true; value: T; stale: boolean; ageMs: number } | { hit: false } {
    const entry = this.store.get(key);
    if (!entry) return { hit: false };
    const current = this.now();
    const ageMs = Math.max(0, current - entry.createdAt);
    if (current > entry.expiresAt) {
      this.store.delete(key);
      return { hit: false };
    }
    // Refresh insertion order for LRU eviction
    this.store.delete(key);
    this.store.set(key, entry);
    return { hit: true, value: entry.value, stale: false, ageMs };
  }

  set(key: string, value: T, ttlMs: number): void {
    const current = this.now();
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      createdAt: current,
      expiresAt: current + Math.max(0, ttlMs),
    });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

export function computeRetryBackoffMs(attempt: number, baseMs = 350, maxMs = 4000): number {
  const safeAttempt = Math.max(0, Math.min(8, attempt));
  const raw = Math.min(maxMs, baseMs * Math.pow(2, safeAttempt));
  return Math.round(raw);
}

export interface ValidationResult<T = string> {
  ok: boolean;
  value?: T;
  error?: string;
}

export function validateUsernameQuery(
  raw: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<string> {
  const normalized = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!normalized) {
    return {
      ok: false,
      error: lang === 'ru' ? 'Введите @username для проверки' : 'Enter a @username to inspect',
    };
  }
  if (normalized.length < 5) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'В Telegram юзернейм должен содержать минимум 5 символов'
          : 'Telegram usernames must be at least 5 characters',
    };
  }
  if (normalized.length > 32) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'Максимальная длина юзернейма — 32 символа'
          : 'Maximum username length is 32 characters',
    };
  }
  if (!/^[a-z][a-z0-9_]*$/.test(normalized)) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'Допустимы только латинские буквы, цифры и _, начиная с буквы'
          : 'Start with a letter and use only Latin letters, digits, or _',
    };
  }
  return { ok: true, value: normalized };
}

export function validatePatternMask(
  raw: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<string> {
  const normalized = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!normalized) {
    return {
      ok: false,
      error: lang === 'ru' ? 'Введите маску, например ab*c или ****' : 'Enter a mask such as ab*c or ****',
    };
  }
  if (!/^[a-z0-9_*?]{2,20}$/.test(normalized)) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'Маска от 2 до 20 символов: a-z, 0-9, _, * или ?'
          : 'Mask must be 2–20 chars: a-z, 0-9, _, *, or ?',
    };
  }
  return { ok: true, value: normalized };
}

export function validatePrefixQuery(
  raw: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<string> {
  const normalized = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!normalized) {
    return {
      ok: false,
      error: lang === 'ru' ? 'Введите начало или часть слова (1–16 символов)' : 'Enter a prefix (1–16 chars)',
    };
  }
  if (!/^[a-z0-9_]{1,16}$/.test(normalized)) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'Префикс: 1–16 символов (a-z, 0-9, _)'
          : 'Prefix: 1–16 chars (a-z, 0-9, _)',
    };
  }
  return { ok: true, value: normalized };
}

export function validateIntRange(
  raw: string | number,
  min: number,
  max: number,
  label: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<number> {
  const trimmed = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: lang === 'ru' ? `${label}: введите целое число` : `${label}: enter a whole number`,
    };
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(num) || num < min || num > max) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? `${label}: значение должно быть от ${min} до ${max}`
          : `${label}: value must be between ${min} and ${max}`,
    };
  }
  return { ok: true, value: num };
}

export function validatePositiveNumberRange(
  raw: string | number,
  min: number,
  max: number,
  label: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<number> {
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  if (!Number.isFinite(num) || num < min || num > max) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? `${label}: число от ${min} до ${max}`
          : `${label}: number between ${min} and ${max}`,
    };
  }
  return { ok: true, value: num };
}

export function validateHttpOrEmptyUrl(
  raw: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<string> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        error:
          lang === 'ru'
            ? 'URL должен начинаться с https:// или http://'
            : 'URL must start with https:// or http://',
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      error: lang === 'ru' ? 'Некорректный URL (пример: https://example.com)' : 'Invalid URL format',
    };
  }
}

export function validateKeyActivationInput(
  raw: string,
  lang: 'ru' | 'en' = 'ru',
): ValidationResult<string> {
  const normalized = raw.trim().toUpperCase();
  if (!normalized) {
    return {
      ok: false,
      error: lang === 'ru' ? 'Введите ключ доступа' : 'Enter an access key',
    };
  }
  if (!/^[A-Z0-9_-]{3,40}$/.test(normalized)) {
    return {
      ok: false,
      error:
        lang === 'ru'
          ? 'Ключ: от 3 до 40 символов (A-Z, 0-9, -, _)'
          : 'Key: 3–40 chars (A-Z, 0-9, -, _)',
    };
  }
  return { ok: true, value: normalized };
}

/**
 * Prevents duplicate identical toast spam inside a sliding window (default 2.4s).
 */
export class ToastDeduper {
  private readonly lastSeen = new Map<string, number>();
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(options?: { windowMs?: number; now?: () => number }) {
    this.windowMs = options?.windowMs ?? 2400;
    this.now = options?.now ?? (() => Date.now());
  }

  shouldEmit(kind: string, message: string): boolean {
    const key = `${kind}::${message.trim()}`;
    const current = this.now();
    const prev = this.lastSeen.get(key);
    if (prev !== undefined && current - prev < this.windowMs) {
      return false;
    }
    this.lastSeen.set(key, current);
    if (this.lastSeen.size > 40) {
      for (const [k, ts] of Array.from(this.lastSeen.entries())) {
        if (current - ts >= this.windowMs) {
          this.lastSeen.delete(k);
        }
      }
    }
    return true;
  }
}

/**
 * Resolves valid tab hash safely and manages per-tab scroll positions without loops.
 */
export function parseTabFromHash<T extends string>(
  hash: string,
  allowedTabs: readonly T[],
  paramName = 'tab',
): T | null {
  const cleaned = hash.replace(/^#/, '');
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const candidate = params.get(paramName);
  if (candidate && (allowedTabs as readonly string[]).includes(candidate)) {
    return candidate as T;
  }
  return null;
}

export function formatTabHash(tab: string, paramName = 'tab'): string {
  const params = new URLSearchParams();
  params.set(paramName, tab);
  return `#${params.toString()}`;
}
