import type {
  PersonalFilterConfig,
  UsernameLengthMode,
  UsernamePattern,
} from '../types.ts';
import { PREMIUM_WORDS, WORDS } from './words.ts';

/** 5 to 8 Latin letters username rule: a-z only, no digits, no underscores. */
export function isValidUsername(value: string): boolean {
  return /^[a-z]{5,8}$/.test(value);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function normalizeFilterPrefix(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, 4);
}

/**
 * Normalizes a 5-8 letter mask like "k*m*t", "-io" (-> "***io"), "-lux" (-> "***lux"),
 * or "be*" (-> "be***").
 * Plain letters without wildcards/leading '-' return '' so prefix handling works unchanged.
 */
export function normalizeFilterMask(raw: string): string {
  const trimmed = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('-')) {
    const suffix = trimmed.slice(1).replace(/[^a-z]/g, '').slice(0, 5);
    if (!suffix) return '';
    const targetLen = suffix.length <= 2 ? 5 : Math.min(8, suffix.length + 3);
    return `${'*'.repeat(Math.max(1, targetLen - suffix.length))}${suffix}`;
  }
  const hasWildcard = trimmed.includes('*') || trimmed.includes('?');
  const clean = trimmed.replace(/\?/g, '*').replace(/[^a-z*]/g, '');
  if (!clean) return '';
  if (!hasWildcard && clean.length < 5) return '';
  if (clean.length > 8) {
    const sliced = clean.slice(0, 8);
    return /^\*+$/.test(sliced) ? '' : sliced;
  }
  const padded =
    clean.length >= 5 ? clean : `${clean}${'*'.repeat(5 - clean.length)}`;
  if (/^\*+$/.test(padded)) return '';
  return padded;
}

export function matchesMask(u: string, mask: string): boolean {
  if (!mask) return true;
  if (!isValidUsername(u) || u.length !== mask.length) return false;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== '*' && u[i] !== mask[i]) return false;
  }
  return true;
}

export function matchesLengthMode(
  u: string,
  lengthMode: UsernameLengthMode = 'any',
): boolean {
  if (lengthMode === '5') return u.length === 5;
  if (lengthMode === '6') return u.length === 6;
  if (lengthMode === '7_8') return u.length === 7 || u.length === 8;
  return u.length >= 5 && u.length <= 8;
}

export function meetsThreshold(estimateTon: number, minTon: number): boolean {
  return estimateTon >= minTon;
}

const VOWELS = 'aeiou';
const RARE = 'qxzjw';
const WORD_RANK = new Map(WORDS.map((w, i) => [w, i] as const));
const PREMIUM_RANK = new Map(PREMIUM_WORDS.map((w, i) => [w, i] as const));

export function shape(u: string): string {
  return [...u].map((ch) => (VOWELS.includes(ch) ? 'v' : 'c')).join('');
}

export function isPalindrome(u: string): boolean {
  if (u.length < 5 || u.length > 8) return false;
  return u === [...u].reverse().join('');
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
    return /^(cv)+c?$/.test(s) || /^(vc)+v?$/.test(s);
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
    lengthMode?: UsernameLengthMode;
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
  const normMask = normalizeFilterMask(filter.mask || '');
  if (!normMask && !matchesLengthMode(clean, filter.lengthMode ?? 'any')) {
    return false;
  }
  const pref = normalizeFilterPrefix(filter.prefix || '');
  if (pref && !clean.startsWith(pref)) return false;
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
  lengthMode: UsernameLengthMode;
  prefix: string;
  mask: string;
  notifyOnFind: boolean;
} {
  return {
    minTon: personal?.minTon ?? globalSettings.minTon,
    wordsOnly: personal?.wordsOnly ?? globalSettings.wordsOnly,
    pattern: personal?.pattern ?? 'any',
    lengthMode: personal?.lengthMode ?? 'any',
    prefix: normalizeFilterPrefix(personal?.prefix || ''),
    mask: normalizeFilterMask(personal?.mask || ''),
    notifyOnFind: personal?.notifyOnFind ?? true,
  };
}

export interface Estimate {
  ton: number;
  isWord: boolean;
}

const LUXURY_SUFFIXES = ['io', 'ex', 'ai', 'ix', 'on', 'os', 'us', 'ia', 'el', 'or', 'lux', 'zen', 'ton'];

/**
 * Resale estimate in TON for 5-8 letter handles.
 * Real common 5-letter & luxury 6-8 letter words score highest;
 * clean aesthetic/brandable names score by rhythm, endings, symmetry, and rarity.
 */
export function estimateTon(u: string): Estimate {
  if (!isValidUsername(u)) return { ton: 0, isWord: false };

  const rank = WORD_RANK.get(u);
  if (rank !== undefined) {
    return { ton: Math.round(150 - (110 * rank) / WORDS.length), isWord: true };
  }

  const premRank = PREMIUM_RANK.get(u);
  if (premRank !== undefined) {
    const lenFactor = u.length === 6 ? 1 : u.length === 7 ? 0.85 : 0.72;
    const base = 115 - (65 * premRank) / Math.max(1, PREMIUM_WORDS.length);
    return { ton: Math.max(25, Math.round(base * lenFactor)), isWord: true };
  }

  const distinct = new Set(u).size;
  if (distinct === 1) return { ton: 80, isWord: false };

  const s = shape(u);
  let ton: number;

  if (u.length === 5) {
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

  // 6-8 letter aesthetic / luxury brandable scoring
  const cleanAlternating = /^(cv)+c?$/.test(s) || /^(vc)+v?$/.test(s);
  const harshCluster = /ccc|vvv/.test(s) || !s.includes('v');
  if (cleanAlternating) ton = u.length === 6 ? 16 : 13;
  else if (!harshCluster) ton = u.length === 6 ? 12 : 10;
  else ton = 3;

  const rare = [...u].filter((ch) => RARE.includes(ch)).length;
  ton -= rare * 3;
  if (LUXURY_SUFFIXES.some((sfx) => u.endsWith(sfx)) && !harshCluster) {
    ton += 6;
  }
  if (isPalindrome(u)) ton += 8;
  if (distinct <= 3) ton += 5;
  if (hasDoubleLetters(u) && !harshCluster) ton += 3;

  return { ton: Math.max(1, ton), isWord: false };
}

const CONS = 'bdfghklmnprstvbdlmnrst';
const PATTERNS_5 = ['cvcvc', 'cvcvc', 'vcvcv', 'cvccv', 'cvvcv', 'cvcvv'];
const PATTERNS_6 = ['cvcvcv', 'vcvcvc', 'cvccvc', 'cvvcvc'];
const PATTERNS_7 = ['cvcvcvc', 'vcvcvcv', 'cvccvcv'];
const PATTERNS_8 = ['cvcvcvcv', 'cvccvcvc'];
const BRAND_ROOTS = ['vel', 'aur', 'zen', 'mir', 'lum', 'sol', 'nex', 'kor', 'val', 'bel', 'ver', 'kyn', 'nor', 'elv', 'sor', 'lux', 'mar', 'kal'];
const BRAND_TAILS = ['ora', 'ex', 'io', 'ix', 'on', 'ia', 'is', 'el', 'ar', 'en', 'os', 'um', 'et'];

function pick(source: string | readonly string[], rand: () => number): string {
  return source[Math.floor(rand() * source.length)] ?? 'a';
}

export function randomBrandable(
  rand: () => number,
  options?: {
    pattern?: UsernamePattern;
    lengthMode?: UsernameLengthMode;
    prefix?: string;
    mask?: string;
  },
): string {
  const pat = options?.pattern ?? 'any';
  const pref = normalizeFilterPrefix(options?.prefix || '');
  const mask = normalizeFilterMask(options?.mask || '');
  const lengthMode = options?.lengthMode ?? 'any';

  let targetLen = 5;
  if (mask) {
    targetLen = mask.length;
  } else if (lengthMode === '5') {
    targetLen = 5;
  } else if (lengthMode === '6') {
    targetLen = 6;
  } else if (lengthMode === '7_8') {
    targetLen = rand() < 0.65 ? 7 : 8;
  } else {
    const r = rand();
    targetLen = r < 0.45 ? 5 : r < 0.8 ? 6 : r < 0.94 ? 7 : 8;
  }

  if (pat === 'palindrome' && !mask) {
    if (targetLen === 5) {
      const c0 = pref[0] || pick(CONS, rand);
      const c1 = pref[1] || pick(VOWELS, rand);
      const c2 = pref[2] || pick(CONS, rand);
      if (pref.length >= 2) return `${c0}${c1}${c2}${c1}${c0}`;
      if (rand() < 0.35 && !pref) {
        const a = pick(VOWELS, rand);
        const b = pick(CONS, rand);
        const c = pick(VOWELS, rand);
        return `${a}${b}${c}${b}${a}`;
      }
      return `${c0}${c1}${c2}${c1}${c0}`;
    }
    if (targetLen === 6) {
      const a = pref[0] || pick(CONS, rand);
      const b = pref[1] || pick(VOWELS, rand);
      const c = pref[2] || pick(CONS, rand);
      return `${a}${b}${c}${c}${b}${a}`;
    }
    const a = pref[0] || pick(CONS, rand);
    const b = pref[1] || pick(VOWELS, rand);
    const c = pref[2] || pick(CONS, rand);
    const d = pick(VOWELS, rand);
    return targetLen === 7
      ? `${a}${b}${c}${d}${c}${b}${a}`
      : `${a}${b}${c}${d}${d}${c}${b}${a}`;
  }

  // Root+tail synthesis for aesthetic 5-7 letter names when unrestricted
  if (
    !mask &&
    !pref &&
    (pat === 'any' || pat === 'rare_free') &&
    targetLen >= 5 &&
    targetLen <= 6 &&
    rand() < 0.45
  ) {
    const root = pick(BRAND_ROOTS, rand);
    const tail = pick(BRAND_TAILS, rand);
    const combined = `${root}${tail}`;
    if (combined.length === targetLen) {
      return combined;
    }
  }

  const pool =
    targetLen === 5
      ? PATTERNS_5
      : targetLen === 6
        ? PATTERNS_6
        : targetLen === 7
          ? PATTERNS_7
          : PATTERNS_8;

  const chosenPattern =
    pat === 'cvcvc'
      ? pool[0]
      : pat === 'doubles' && targetLen === 5
        ? rand() < 0.65
          ? 'cvccv'
          : 'cvvcv'
        : pick(pool, rand);

  const letters = [...chosenPattern].map((p) =>
    pick(p === 'c' ? CONS : VOWELS, rand),
  );
  if (pat === 'doubles' && !mask) {
    const pairIdx = Math.min(targetLen - 2, rand() < 0.5 ? 1 : 2);
    const ch = chosenPattern[pairIdx] === 'v' ? pick(VOWELS, rand) : pick(CONS, rand);
    letters[pairIdx] = ch;
    letters[pairIdx + 1] = ch;
  }
  if (pref) {
    for (let i = 0; i < pref.length && i < targetLen; i++) {
      letters[i] = pref[i];
    }
  }
  if (mask) {
    for (let i = 0; i < targetLen; i++) {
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
 * System/reserved/frequently-frozen Telegram usernames that look empty on t.me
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
  'support', 'telegram', 'official', 'security', 'settings', 'account',
  'payment', 'airdrop', 'giveaway', 'fragment', 'premium', 'channel',
]);

export function isReservedOrLockedUsername(username: string): boolean {
  return RESERVED_OR_LOCKED_USERNAMES.has(normalizeUsername(username));
}

export function pickCandidates(opts: {
  count: number;
  minTon: number;
  wordsOnly: boolean;
  pattern?: UsernamePattern;
  lengthMode?: UsernameLengthMode;
  prefix?: string;
  mask?: string;
  rand?: () => number;
}): Candidate[] {
  const rand = opts.rand ?? Math.random;
  const pattern = opts.pattern ?? 'any';
  const lengthMode = opts.lengthMode ?? 'any';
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
        lengthMode,
        prefix,
        mask,
      })
    ) {
      out.set(username, { username, ton: est.ton, isWord: est.isWord });
    }
  };

  const allWords =
    lengthMode === '5'
      ? WORDS
      : lengthMode === '6' || lengthMode === '7_8'
        ? PREMIUM_WORDS
        : [...PREMIUM_WORDS, ...WORDS];

  const matchingWords = allWords.filter((w) => {
    if (isReservedOrLockedUsername(w)) return false;
    const est = estimateTon(w);
    return matchesPersonalFilter(w, est.ton, true, {
      minTon: opts.minTon,
      wordsOnly: true,
      pattern,
      lengthMode,
      prefix,
      mask,
    });
  });

  // Favor curated premium words & aesthetic brandables (~80% brandables when wordsOnly is off)
  const wordShare = opts.wordsOnly
    ? opts.count
    : Math.min(3, Math.max(1, Math.floor(opts.count / 5)));
  for (
    let i = 0;
    i < Math.min(wordShare * 5, matchingWords.length * 3) && out.size < wordShare;
    i++
  ) {
    if (matchingWords.length === 0) break;
    add(pick(matchingWords, rand));
  }

  if (!opts.wordsOnly) {
    const budget = mask ? opts.count * 100 : opts.count * 40;
    for (let i = 0; i < budget && out.size < opts.count; i++) {
      add(randomBrandable(rand, { pattern, lengthMode, prefix, mask }));
    }
  }
  return [...out.values()];
}
