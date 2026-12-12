import type { PersonalFilterConfig, UsernamePattern } from '../types.ts';
import { WORDS } from './words.ts';

/** Exact 5-letter Latin username rule: a-z only, no digits, no underscores. */
export function isValidUsername(value: string): boolean {
  return /^[a-z]{5}$/.test(value);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function normalizeFilterPrefix(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, 3);
}

/**
 * Normalizes a 5-letter mask like "k*m*t", "-io" (-> "***io"), or "be*" (-> "be***").
 * Plain letters without wildcards/leading '-' return '' so prefix handling works unchanged.
 */
export function normalizeFilterMask(raw: string): string {
  const trimmed = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('-')) {
    const suffix = trimmed.slice(1).replace(/[^a-z]/g, '').slice(0, 4);
    if (!suffix) return '';
    return `${'*'.repeat(5 - suffix.length)}${suffix}`;
  }
  const hasWildcard = trimmed.includes('*') || trimmed.includes('?');
  const clean = trimmed.replace(/\?/g, '*').replace(/[^a-z*]/g, '');
  if (!clean) return '';
  if (!hasWildcard && clean.length < 5) return '';
  const padded =
    clean.length >= 5 ? clean.slice(0, 5) : `${clean}${'*'.repeat(5 - clean.length)}`;
  if (padded === '*****') return '';
  return padded;
}

export function matchesMask(u: string, mask: string): boolean {
  if (!mask) return true;
  if (!isValidUsername(u) || mask.length !== 5) return false;
  for (let i = 0; i < 5; i++) {
    if (mask[i] !== '*' && u[i] !== mask[i]) return false;
  }
  return true;
}

export function meetsThreshold(estimateTon: number, minTon: number): boolean {
  return estimateTon >= minTon;
}

const VOWELS = 'aeiou';
const RARE = 'qxzjw';
const WORD_RANK = new Map(WORDS.map((w, i) => [w, i] as const));

export function shape(u: string): string {
  return [...u].map((ch) => (VOWELS.includes(ch) ? 'v' : 'c')).join('');
}

export function isPalindrome(u: string): boolean {
  return u.length === 5 && u[0] === u[4] && u[1] === u[3];
}

export function hasRareLetter(u: string): boolean {
  return [...u].some((ch) => RARE.includes(ch));
}

export function hasDoubleLetters(u: string): boolean {
  return /(.)\1/.test(u);
}

export function matchesPattern(u: string, pattern: UsernamePattern): boolean {
  if (!isValidUsername(u)) return false;
  if (pattern === 'any') return true;
  if (pattern === 'palindrome') return isPalindrome(u);
  if (pattern === 'cvcvc') {
    const s = shape(u);
    return s === 'cvcvc' || s === 'vcvcv';
  }
  if (pattern === 'rare_free') {
    return !hasRareLetter(u);
  }
  if (pattern === 'doubles') {
    return hasDoubleLetters(u);
  }
  return true;
}

export function matchesPersonalFilter(
  username: string,
  ton: number,
  isWord: boolean,
  filter: {
    minTon: number;
    wordsOnly: boolean;
    pattern?: UsernamePattern;
    prefix?: string;
    mask?: string;
  },
): boolean {
  const clean = normalizeUsername(username);
  if (!isValidUsername(clean)) return false;
  if (ton < filter.minTon) return false;
  if (filter.wordsOnly && !isWord) return false;
  const pat = filter.pattern ?? 'any';
  if (!matchesPattern(clean, pat)) return false;
  const pref = normalizeFilterPrefix(filter.prefix || '');
  if (pref && !clean.startsWith(pref)) return false;
  const normMask = normalizeFilterMask(filter.mask || '');
  if (normMask && !matchesMask(clean, normMask)) return false;
  return true;
}

export function getEffectiveFilter(
  globalSettings: { minTon: number; wordsOnly: boolean },
  personal?: PersonalFilterConfig,
): {
  minTon: number;
  wordsOnly: boolean;
  pattern: UsernamePattern;
  prefix: string;
  mask: string;
  notifyOnFind: boolean;
} {
  return {
    minTon: personal?.minTon ?? globalSettings.minTon,
    wordsOnly: personal?.wordsOnly ?? globalSettings.wordsOnly,
    pattern: personal?.pattern ?? 'any',
    prefix: normalizeFilterPrefix(personal?.prefix || ''),
    mask: normalizeFilterMask(personal?.mask || ''),
    notifyOnFind: personal?.notifyOnFind ?? true,
  };
}

export interface Estimate {
  ton: number;
  isWord: boolean;
}

/**
 * Rough resale estimate in TON. Real common words are worth the most;
 * brandable names are scored by pronounceability, symmetry, and rarity.
 */
export function estimateTon(u: string): Estimate {
  if (!isValidUsername(u)) return { ton: 0, isWord: false };

  const rank = WORD_RANK.get(u);
  if (rank !== undefined) {
    return { ton: Math.round(150 - (110 * rank) / WORDS.length), isWord: true };
  }

  const distinct = new Set(u).size;
  if (distinct === 1) return { ton: 80, isWord: false };

  const s = shape(u);
  let ton: number;
  if (s === 'cvcvc' || s === 'vcvcv') ton = 14;
  else if (s === 'cvccv' || s === 'cvvcv' || s === 'cvcvv' || s === 'vccvc')
    ton = 11;
  else if (/ccc|vvv/.test(s) || !s.includes('v')) ton = 2;
  else ton = 7;

  const rare = [...u].filter((ch) => RARE.includes(ch)).length;
  ton -= rare * 4;
  if (u === [...u].reverse().join('')) ton += 6;
  if (distinct === 2) ton += 6;
  if (/(.)\1/.test(u) && s !== 'cvccv') ton -= 2;

  return { ton: Math.max(1, ton), isWord: false };
}

const CONS = 'bdfghklmnprstvbdlmnrst';
const PATTERNS = ['cvcvc', 'cvcvc', 'vcvcv', 'cvccv', 'cvvcv', 'cvcvv'];

function pick(source: string | readonly string[], rand: () => number): string {
  return source[Math.floor(rand() * source.length)] ?? 'a';
}

export function randomBrandable(
  rand: () => number,
  options?: { pattern?: UsernamePattern; prefix?: string; mask?: string },
): string {
  const pat = options?.pattern ?? 'any';
  const pref = normalizeFilterPrefix(options?.prefix || '');
  const mask = normalizeFilterMask(options?.mask || '');

  if (pat === 'palindrome' && !mask) {
    const c0 = pref[0] || pick(CONS, rand);
    const c1 = pref[1] || pick(VOWELS, rand);
    const c2 = pref[2] || pick(CONS, rand);
    if (pref.length >= 2) {
      return `${c0}${c1}${c2}${c1}${c0}`;
    }
    const useVcvcv = rand() < 0.35;
    if (useVcvcv) {
      const a = pref[0] && VOWELS.includes(pref[0]) ? pref[0] : pick(VOWELS, rand);
      const b = pick(CONS, rand);
      const c = pick(VOWELS, rand);
      return `${a}${b}${c}${b}${a}`;
    }
    const a = pref[0] || pick(CONS, rand);
    const b = pick(VOWELS, rand);
    const c = pick(CONS, rand);
    return `${a}${b}${c}${b}${a}`;
  }

  const chosenPattern =
    pat === 'cvcvc'
      ? rand() < 0.75
        ? 'cvcvc'
        : 'vcvcv'
      : pat === 'doubles'
        ? rand() < 0.65
          ? 'cvccv'
          : 'cvvcv'
        : pick(PATTERNS, rand);

  const letters = [...chosenPattern].map((p) =>
    pick(p === 'c' ? CONS : VOWELS, rand),
  );
  if (pat === 'doubles' && !mask) {
    const pairIdx = rand() < 0.5 ? 1 : 2;
    const ch = chosenPattern[pairIdx] === 'v' ? pick(VOWELS, rand) : pick(CONS, rand);
    letters[pairIdx] = ch;
    letters[pairIdx + 1] = ch;
  }
  if (pref) {
    for (let i = 0; i < pref.length && i < 5; i++) {
      letters[i] = pref[i];
    }
  }
  if (mask) {
    for (let i = 0; i < 5; i++) {
      if (mask[i] !== '*') {
        letters[i] = mask[i];
      }
    }
  }
  return letters.join('');
}

export interface Candidate {
  username: string;
  ton: number;
  isWord: boolean;
}

/**
 * 5-letter system/reserved/frequently-frozen Telegram usernames that look empty on t.me
 * and Unavailable on Fragment yet Telegram rejects when trying to claim.
 */
export const RESERVED_OR_LOCKED_USERNAMES = new Set([
  'admin', 'login', 'guest', 'staff', 'owner', 'rules', 'terms', 'users',
  'chats', 'group', 'voice', 'calls', 'inbox', 'notif', 'alert', 'crash',
  'error', 'panel', 'cards', 'banks', 'money', 'coins', 'token', 'bonus',
  'promo', 'gifts', 'stars', 'robot', 'helps', 'infos', 'links', 'packs',
  'files', 'store', 'trade', 'proxy', 'cloud', 'media', 'video', 'audio',
  'music', 'games', 'apple', 'world', 'house', 'super', 'prime', 'order',
  'deals', 'sales', 'press', 'email', 'phone', 'gmail', 'yahoo', 'steam',
  'nitro', 'boost', 'memes', 'viral', 'sport', 'crypt', 'walls', 'tonco',
  'payme', 'tgbot', 'tgapp', 'slots', 'poker', 'scams', 'hacks', 'leaks',
  'abuse', 'fraud', 'spams', 'dumps', 'fakes', 'check', 'share', 'start',
  'stats', 'about', 'hello', 'legal', 'privy', 'tests', 'debug', 'boter',
  'payed', 'shops', 'marts', 'forum', 'blogs', 'posts', 'feeds', 'clips',
  'reels', 'short', 'story', 'likes', 'views', 'subsc', 'donat', 'funds',
]);

export function isReservedOrLockedUsername(username: string): boolean {
  return RESERVED_OR_LOCKED_USERNAMES.has(normalizeUsername(username));
}

export function pickCandidates(opts: {
  count: number;
  minTon: number;
  wordsOnly: boolean;
  pattern?: UsernamePattern;
  prefix?: string;
  mask?: string;
  rand?: () => number;
}): Candidate[] {
  const rand = opts.rand ?? Math.random;
  const pattern = opts.pattern ?? 'any';
  const prefix = normalizeFilterPrefix(opts.prefix || '');
  const mask = normalizeFilterMask(opts.mask || '');
  const out = new Map<string, Candidate>();

  const add = (username: string) => {
    if (isReservedOrLockedUsername(username)) return;
    const est = estimateTon(username);
    if (
      matchesPersonalFilter(username, est.ton, est.isWord, {
        minTon: opts.minTon,
        wordsOnly: opts.wordsOnly,
        pattern,
        prefix,
        mask,
      })
    ) {
      out.set(username, { username, ton: est.ton, isWord: est.isWord });
    }
  };

  const matchingWords = WORDS.filter((w) => {
    if (isReservedOrLockedUsername(w)) return false;
    const est = estimateTon(w);
    return matchesPersonalFilter(w, est.ton, true, {
      minTon: opts.minTon,
      wordsOnly: true,
      pattern,
      prefix,
      mask,
    });
  });

  // When wordsOnly is off, favor fresh brandable names (~80%) because dictionary words
  // are disproportionately frozen from banned/inactive accounts in Telegram.
  const wordShare = opts.wordsOnly
    ? opts.count
    : Math.min(2, Math.max(1, Math.floor(opts.count / 6)));
  for (
    let i = 0;
    i < Math.min(wordShare * 4, matchingWords.length * 3) && out.size < wordShare;
    i++
  ) {
    if (matchingWords.length === 0) break;
    add(pick(matchingWords, rand));
  }

  if (!opts.wordsOnly) {
    const budget = mask ? opts.count * 90 : opts.count * 35;
    for (let i = 0; i < budget && out.size < opts.count; i++) {
      add(randomBrandable(rand, { pattern, prefix, mask }));
    }
  }
  return [...out.values()];
}
