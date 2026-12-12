import type {
  BotStoreData,
  FragmentBidAlert,
  FragmentPricePoint,
  WatchlistEntry,
} from './types.ts';

export interface RecordFragmentPriceInput {
  username: string;
  priceTon: number | null;
  status: FragmentPricePoint['status'];
  now?: Date;
}

export interface RecordFragmentPriceOutcome {
  store: BotStoreData;
  alert: FragmentBidAlert | null;
  similarMatches: string[];
}

export function findSimilarTrackedHandles(
  store: BotStoreData,
  username: string,
): string[] {
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  const len = clean.length;
  const suffix2 = clean.slice(-2);
  const prefix2 = clean.slice(0, 2);

  const trackedKeys = Object.keys(store.fragmentPriceHistory ?? {});
  const results: string[] = [];
  for (const key of trackedKeys) {
    if (key === clean) continue;
    if (
      key.length === len ||
      key.endsWith(suffix2) ||
      key.startsWith(prefix2)
    ) {
      results.push(key);
    }
  }
  return results.slice(0, 4);
}

export function recordFragmentPriceSnapshot(
  store: BotStoreData,
  input: RecordFragmentPriceInput,
): RecordFragmentPriceOutcome {
  const clean = input.username.trim().replace(/^@+/, '').toLowerCase();
  const nowIso = (input.now ?? new Date()).toISOString();
  const historyMap: Record<string, FragmentPricePoint[]> = {
    ...(store.fragmentPriceHistory ?? {}),
  };

  if (
    typeof input.priceTon !== 'number' ||
    !Number.isFinite(input.priceTon) ||
    input.priceTon <= 0
  ) {
    return {
      store,
      alert: null,
      similarMatches: findSimilarTrackedHandles(store, clean),
    };
  }

  const prevList = [...(historyMap[clean] ?? [])];
  const prevLatest = prevList.length > 0 ? prevList[prevList.length - 1] : null;
  const prevMin =
    prevList.length > 0
      ? Math.min(...prevList.map((p) => p.priceTon))
      : null;

  const nextPoint: FragmentPricePoint = {
    priceTon: Math.round(input.priceTon * 100) / 100,
    status: input.status,
    recordedAt: nowIso,
  };

  // Avoid appending noisy identical consecutive prices within 1 minute
  const shouldAppend =
    !prevLatest ||
    prevLatest.priceTon !== nextPoint.priceTon ||
    prevLatest.status !== nextPoint.status;
  const updatedHistory = shouldAppend
    ? [...prevList, nextPoint].slice(-20)
    : prevList;
  historyMap[clean] = updatedHistory;

  // Detect minimum bid drop for this lot or comparable lot benchmark
  let alert: FragmentBidAlert | null = null;
  const referencePrev = prevMin ?? prevLatest?.priceTon ?? null;
  const similarMatches = findSimilarTrackedHandles(store, clean);

  if (referencePrev !== null && nextPoint.priceTon < referencePrev) {
    const dropPercent = Math.max(
      1,
      Math.round(((referencePrev - nextPoint.priceTon) / referencePrev) * 100),
    );
    alert = {
      id: `falert_${clean}_${Date.now()}`,
      username: clean,
      previousPriceTon: referencePrev,
      currentPriceTon: nextPoint.priceTon,
      dropPercent,
      similarTo: similarMatches[0] || null,
      recordedAt: nowIso,
    };
  } else if (prevList.length === 0 && similarMatches.length > 0) {
    // Compare against the minimum recorded price of similar lots
    const simPrices = similarMatches
      .map((s) => historyMap[s]?.[historyMap[s].length - 1]?.priceTon)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (simPrices.length > 0) {
      const simLowest = Math.min(...simPrices);
      if (nextPoint.priceTon < simLowest * 0.9) {
        const dropPercent = Math.max(
          1,
          Math.round(((simLowest - nextPoint.priceTon) / simLowest) * 100),
        );
        alert = {
          id: `falert_${clean}_${Date.now()}`,
          username: clean,
          previousPriceTon: simLowest,
          currentPriceTon: nextPoint.priceTon,
          dropPercent,
          similarTo: similarMatches[0],
          recordedAt: nowIso,
        };
      }
    }
  }

  const nextWatchlist: WatchlistEntry[] = (store.watchlist ?? []).map((w) => {
    if (w.username !== clean) return w;
    const minPriceTon =
      typeof w.minPriceTon === 'number'
        ? Math.min(w.minPriceTon, nextPoint.priceTon)
        : nextPoint.priceTon;
    return {
      ...w,
      lastPriceTon: nextPoint.priceTon,
      minPriceTon,
      priceHistory: updatedHistory,
    };
  });

  const nextAlerts = alert
    ? [alert, ...(store.fragmentAlerts ?? [])].slice(0, 30)
    : store.fragmentAlerts ?? [];

  return {
    store: {
      ...store,
      fragmentPriceHistory: historyMap,
      fragmentAlerts: nextAlerts,
      watchlist: nextWatchlist,
    },
    alert,
    similarMatches,
  };
}
