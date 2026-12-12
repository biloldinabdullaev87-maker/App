import type { UsernameLengthMode, UsernamePattern } from '../types.ts';
import {
  estimateTon,
  isReservedOrLockedUsername,
  isValidUsername,
  pickCandidates,
  type Candidate,
} from './candidates.ts';
import { parseFragment, tmeLooksFree } from './pages.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export type FinderStatus = 'free' | 'taken' | 'fragment' | 'locked';

export interface FinderCheckResult {
  username: string;
  ton: number;
  isWord: boolean;
  status: FinderStatus;
  confirmed: boolean;
  note: string;
  fragmentPriceTon?: number | null;
}

export interface SearchProgress {
  checked: number;
  found: number;
}

export interface SearchOutcome {
  found: FinderCheckResult[];
  allChecked: FinderCheckResult[];
  checked: number;
  warning: string | null;
}

export type FetchLike = (
  url: string,
  init?: RequestInit,
) => Promise<{ status: number; ok: boolean; text: () => Promise<string> }>;

const defaultFetcher: FetchLike = (url, init) => fetch(url, init);

export async function checkOneCandidate(
  candidate: Candidate,
  fetcher: FetchLike = defaultFetcher,
): Promise<FinderCheckResult> {
  const base = {
    username: candidate.username,
    ton: candidate.ton,
    isWord: candidate.isWord,
  };

  if (isReservedOrLockedUsername(candidate.username)) {
    return {
      ...base,
      status: 'locked',
      confirmed: true,
      note: 'Зарезервировано или ограничено Telegram (недоступно)',
    };
  }

  const fragmentRes = await fetcher(
    `https://fragment.com/username/${candidate.username}`,
    {
      redirect: 'manual',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(4500),
    },
  );

  if (
    fragmentRes.status !== 200 &&
    (fragmentRes.status < 300 || fragmentRes.status >= 400)
  ) {
    throw new Error(
      `Fragment answered ${fragmentRes.status} for ${candidate.username}`,
    );
  }

  const fragment = parseFragment(
    fragmentRes.status,
    fragmentRes.status === 200 ? await fragmentRes.text() : '',
  );
  if (fragment.onFragment) {
    const priceSuffix =
      typeof fragment.priceTon === 'number' && fragment.priceTon > 0
        ? ` · ${fragment.priceTon} TON`
        : '';
    return {
      ...base,
      status: 'fragment',
      confirmed: true,
      note: `Fragment: ${fragment.label}${priceSuffix}`,
      fragmentPriceTon: fragment.priceTon ?? null,
    };
  }

  const tmeRes = await fetcher(`https://t.me/${candidate.username}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(4500),
  });
  if (!tmeRes.ok || !tmeLooksFree(await tmeRes.text())) {
    return {
      ...base,
      status: 'taken',
      confirmed: true,
      note: 'Занят в Telegram',
    };
  }

  return {
    ...base,
    status: 'free',
    confirmed: false,
    note: candidate.isWord
      ? 'Нет на Fragment/t.me (у слов бывает скрытый блок ТГ — проверь при установке)'
      : 'Чистый бренд · не найден на Fragment и t.me',
  };
}

export async function checkSingleUsername(
  username: string,
  fetcher: FetchLike = defaultFetcher,
): Promise<FinderCheckResult> {
  if (!isValidUsername(username)) {
    throw new Error('INVALID_USERNAME');
  }
  const est = estimateTon(username);
  return checkOneCandidate(
    { username, ton: est.ton, isWord: est.isWord },
    fetcher,
  );
}

export async function runGemSearch(opts: {
  minTon: number;
  wordsOnly: boolean;
  pattern?: UsernamePattern;
  lengthMode?: UsernameLengthMode;
  prefix?: string;
  mask?: string;
  knownUsernames: Set<string>;
  want?: number;
  maxChecks?: number;
  budgetMs?: number;
  pauseMs?: number;
  fetcher?: FetchLike;
  rand?: () => number;
  onProgress?: (progress: SearchProgress) => void;
}): Promise<SearchOutcome> {
  const want = opts.want ?? 5;
  const maxChecks = opts.maxChecks ?? 12;
  const deadline = Date.now() + (opts.budgetMs ?? 18_000);
  const pauseMs = opts.pauseMs ?? 180;
  const fetcher = opts.fetcher ?? defaultFetcher;

  const found: FinderCheckResult[] = [];
  const allChecked: FinderCheckResult[] = [];
  const seen = new Set(opts.knownUsernames);
  let checked = 0;
  let networkFailures = 0;
  let warning: string | null = null;

  for (let round = 0; round < 4; round++) {
    if (found.length >= want || checked >= maxChecks || Date.now() > deadline) {
      break;
    }

    const candidates = pickCandidates({
      count: 24,
      minTon: opts.minTon,
      wordsOnly: opts.wordsOnly,
      pattern: opts.pattern,
      lengthMode: opts.lengthMode,
      prefix: opts.prefix,
      mask: opts.mask,
      rand: opts.rand,
    }).filter((c) => !seen.has(c.username));

    for (const candidate of candidates) {
      if (
        found.length >= want ||
        checked >= maxChecks ||
        Date.now() > deadline
      ) {
        break;
      }
      seen.add(candidate.username);
      try {
        const res = await checkOneCandidate(candidate, fetcher);
        checked += 1;
        allChecked.push(res);
        if (res.status === 'free') {
          found.push(res);
        }
        opts.onProgress?.({ checked, found: found.length });
      } catch {
        networkFailures += 1;
        if (networkFailures >= 3 && checked === 0) {
          warning =
            'Внешняя проверка Fragment/t.me временно недоступна из этой сети.';
          return { found, allChecked, checked, warning };
        }
      }

      if (pauseMs > 0) {
        await new Promise((r) => setTimeout(r, pauseMs));
      }
    }
  }

  return { found, allChecked, checked, warning };
}
