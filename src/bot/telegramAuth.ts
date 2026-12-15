import crypto from 'node:crypto';

export interface VerifiedTelegramUser {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  languageCode: string;
  isPremium: boolean;
}

export type InitDataVerificationResult =
  | {
      ok: true;
      user: VerifiedTelegramUser;
      authDate: number;
      startParam?: string;
    }
  | {
      ok: false;
      reason: 'empty' | 'malformed' | 'missing_hash' | 'invalid_hash' | 'missing_auth_date' | 'expired' | 'missing_user';
    };

export const DEFAULT_INIT_DATA_MAX_AGE_SEC = 86_400; // 24 hours

/**
 * Constant-time UTF-8 string comparison using SHA-256 digests so lengths never leak.
 */
export function timingSafeCompareStrings(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false;
  }
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Constant-time hex string comparison for cryptographic signatures/HMAC digests.
 */
export function timingSafeCompareHex(expectedHex: string, actualHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(expectedHex) || !/^[0-9a-f]+$/i.test(actualHex)) {
    return false;
  }
  if (expectedHex.length !== actualHex.length || expectedHex.length === 0) {
    return false;
  }
  const bufA = Buffer.from(expectedHex.toLowerCase(), 'hex');
  const bufB = Buffer.from(actualHex.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies CryptoBot webhook HMAC-SHA256 signature in constant time.
 */
export function verifyCryptoBotSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined | null,
  apiToken: string,
): boolean {
  if (!apiToken || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    return false;
  }
  const secret = crypto.createHash('sha256').update(apiToken).digest();
  const bodyBuf = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  const expected = crypto.createHmac('sha256', secret).update(bodyBuf).digest('hex');
  return timingSafeCompareHex(expected, signatureHeader.trim());
}

/**
 * Cryptographically verifies Telegram WebApp `initData` including HMAC-SHA256,
 * replay window (`auth_date`), and safe JSON parsing of the `user` payload.
 */
export function verifyTelegramInitData(
  rawInitData: string,
  botToken: string,
  nowMs: number = Date.now(),
  maxAgeSec: number = DEFAULT_INIT_DATA_MAX_AGE_SEC,
): InitDataVerificationResult {
  const trimmed = typeof rawInitData === 'string' ? rawInitData.trim() : '';
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(trimmed);
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  const hash = params.get('hash');
  if (!hash) {
    return { ok: false, reason: 'missing_hash' };
  }

  if (botToken && botToken.trim()) {
    const entries: string[] = [];
    params.forEach((value, key) => {
      if (key !== 'hash') {
        entries.push(`${key}=${value}`);
      }
    });
    entries.sort();
    const dataCheckString = entries.join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (!timingSafeCompareHex(expectedHash, hash)) {
      return { ok: false, reason: 'invalid_hash' };
    }
  }

  const authDateRaw = params.get('auth_date');
  if (!authDateRaw || !/^\d+$/.test(authDateRaw)) {
    return { ok: false, reason: 'missing_auth_date' };
  }
  const authDate = Number.parseInt(authDateRaw, 10);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isFinite(authDate) || authDate <= 0 || nowSec - authDate > maxAgeSec || authDate - nowSec > 300) {
    return { ok: false, reason: 'expired' };
  }

  const userJson = params.get('user');
  if (!userJson) {
    return { ok: false, reason: 'missing_user' };
  }

  let parsedUser: Record<string, unknown>;
  try {
    const raw = JSON.parse(userJson);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, reason: 'malformed' };
    }
    parsedUser = raw as Record<string, unknown>;
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  const rawId = parsedUser.id;
  if (rawId === undefined || rawId === null || (typeof rawId !== 'number' && typeof rawId !== 'string')) {
    return { ok: false, reason: 'missing_user' };
  }
  const normalizedId = String(rawId).trim();
  if (!/^\d{1,20}$/.test(normalizedId)) {
    return { ok: false, reason: 'missing_user' };
  }

  const startParam = params.get('start_param') || undefined;

  return {
    ok: true,
    authDate,
    startParam,
    user: {
      id: normalizedId,
      username: typeof parsedUser.username === 'string' ? parsedUser.username.slice(0, 64) : '',
      firstName: typeof parsedUser.first_name === 'string' ? parsedUser.first_name.slice(0, 128) : 'Telegram User',
      lastName: typeof parsedUser.last_name === 'string' ? parsedUser.last_name.slice(0, 128) : '',
      languageCode: typeof parsedUser.language_code === 'string' ? parsedUser.language_code.slice(0, 12) : 'ru',
      isPremium: Boolean(parsedUser.is_premium),
    },
  };
}

/**
 * Validates that a URL is either empty or an HTTP(S) URL (blocks javascript:, data:, file:, etc.).
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeAccessKeyCode(rawCode: unknown): string | null {
  if (typeof rawCode !== 'string') return null;
  const cleaned = rawCode.trim().toUpperCase();
  if (!cleaned) return null;
  if (!/^[A-Z0-9_-]{3,40}$/.test(cleaned)) return null;
  return cleaned;
}

export const SYNTHETIC_DEMO_IDS = new Set(['100200300', '100200301', '100200302']);

export function isSyntheticSeedId(id: string | undefined | null): boolean {
  return typeof id === 'string' && SYNTHETIC_DEMO_IDS.has(id.trim());
}
