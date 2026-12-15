import type { MiniAppState } from '../../api';
import type { BotLang, TariffPlan } from '../../bot/types';

export type GemSortMode = 'ton' | 'recent' | 'length';

export interface RealAlertItem {
  id: string;
  kind: 'sniper_free' | 'bid_drop';
  username: string;
  titleRu: string;
  titleEn: string;
  detailRu: string;
  detailEn: string;
  tonValue: number | null;
  dropPercent?: number;
  recordedAt: string;
}

export interface RealActivityItem {
  id: string;
  kind: 'saved' | 'gem' | 'search' | 'invoice';
  label: string;
  meta: string;
  valueText: string;
  timestamp: string;
  status: 'positive' | 'neutral' | 'pending';
}

export interface PortfolioMetrics {
  savedTotalTon: number;
  freeGemsTotalTon: number;
  topFreeGem: MiniAppState['freeGems'][number] | null;
  sniperFreeCount: number;
  sniperFragmentCount: number;
  sniperTotalCount: number;
  bidDropsCount: number;
  activeAlerts: RealAlertItem[];
  recentActivity: RealActivityItem[];
}

export function getTimeOfDayGreeting(hour: number, lang: BotLang): string {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized < 12) {
    return lang === 'en' ? 'Good morning' : 'Доброе утро';
  }
  if (normalized >= 12 && normalized < 18) {
    return lang === 'en' ? 'Good afternoon' : 'Добрый день';
  }
  if (normalized >= 18 && normalized < 23) {
    return lang === 'en' ? 'Good evening' : 'Добрый вечер';
  }
  return lang === 'en' ? 'Good night' : 'Доброй ночи';
}

export function computePlanUsdt(plan: Pick<TariffPlan, 'usdtPrice' | 'starsPrice'>): number {
  if (typeof plan.usdtPrice === 'number' && plan.usdtPrice > 0) {
    return Number(plan.usdtPrice.toFixed(2));
  }
  return Math.max(0.5, Number((plan.starsPrice / 50).toFixed(2)));
}

export function sortFreeGems(
  gems: MiniAppState['freeGems'],
  sortBy: GemSortMode,
): MiniAppState['freeGems'] {
  const copy = [...gems];
  if (sortBy === 'length') {
    return copy.sort(
      (a, b) =>
        a.username.length - b.username.length ||
        b.estimateTon - a.estimateTon,
    );
  }
  if (sortBy === 'recent') {
    return copy.sort(
      (a, b) =>
        new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime(),
    );
  }
  return copy.sort((a, b) => b.estimateTon - a.estimateTon);
}

export function computePortfolioMetrics(state: MiniAppState): PortfolioMetrics {
  const savedTotalTon = state.saved.reduce((sum, item) => {
    const val = typeof item.estimateTon === 'number' && item.estimateTon > 0 ? item.estimateTon : 0;
    return sum + val;
  }, 0);

  const freeGemsTotalTon = state.freeGems.reduce((sum, item) => {
    const val = typeof item.estimateTon === 'number' && item.estimateTon > 0 ? item.estimateTon : 0;
    return sum + val;
  }, 0);

  const topFreeGem =
    state.freeGems.length > 0
      ? [...state.freeGems].sort((a, b) => b.estimateTon - a.estimateTon)[0]
      : null;

  const watchlist = state.watchlist || [];
  const sniperFreeCount = watchlist.filter((w) => w.lastStatus === 'free').length;
  const sniperFragmentCount = watchlist.filter((w) => w.lastStatus === 'fragment').length;
  const sniperTotalCount = watchlist.length;

  const fragmentAlerts = state.fragmentAlerts || [];

  const sniperAlerts: RealAlertItem[] = watchlist
    .filter((w) => w.lastStatus === 'free')
    .map((w) => ({
      id: `sniper-free-${w.id}`,
      kind: 'sniper_free' as const,
      username: w.username,
      titleRu: `@${w.username} освободился`,
      titleEn: `@${w.username} is available`,
      detailRu: 'Позиция из снайпера готова к проверке',
      detailEn: 'Sniper target is now available to claim',
      tonValue: typeof w.lastPriceTon === 'number' ? w.lastPriceTon : null,
      recordedAt: w.lastCheckedAt || w.createdAt,
    }));

  const bidDropAlerts: RealAlertItem[] = fragmentAlerts.map((a) => ({
    id: `bid-drop-${a.id}`,
    kind: 'bid_drop' as const,
    username: a.username,
    titleRu: `@${a.username} подешевел на ${a.dropPercent}%`,
    titleEn: `@${a.username} dropped ${a.dropPercent}%`,
    detailRu: `${a.previousPriceTon} TON → ${a.currentPriceTon} TON`,
    detailEn: `${a.previousPriceTon} TON → ${a.currentPriceTon} TON`,
    tonValue: a.currentPriceTon,
    dropPercent: a.dropPercent,
    recordedAt: a.recordedAt,
  }));

  const activeAlerts = [...sniperAlerts, ...bidDropAlerts].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
  );

  const savedActivity: RealActivityItem[] = state.saved.slice(0, 4).map((s) => ({
    id: `saved-${s.username}`,
    kind: 'saved' as const,
    label: `@${s.username}`,
    meta: 'saved',
    valueText: s.estimateTon ? `≈ ${s.estimateTon} TON` : 't.me',
    timestamp: s.createdAt,
    status: 'positive' as const,
  }));

  const gemActivity: RealActivityItem[] = state.freeGems.slice(0, 4).map((g) => ({
    id: `gem-${g.username}`,
    kind: 'gem' as const,
    label: `@${g.username}`,
    meta: g.isWord ? 'word' : 'brand',
    valueText: `≈ ${g.estimateTon} TON`,
    timestamp: g.checkedAt,
    status: 'positive' as const,
  }));

  const txActivity: RealActivityItem[] = (state.transactions || [])
    .slice(0, 4)
    .map((tx) => ({
      id: `tx-${tx.id}`,
      kind: tx.title.includes('@CryptoBot') ? ('invoice' as const) : ('search' as const),
      label: tx.title,
      meta: tx.date,
      valueText: tx.amount,
      timestamp: tx.date,
      status: tx.status === 'pending' ? ('pending' as const) : ('neutral' as const),
    }));

  const recentActivity = [...savedActivity, ...gemActivity, ...txActivity]
    .sort((a, b) => {
      const ta = Date.parse(a.timestamp) || 0;
      const tb = Date.parse(b.timestamp) || 0;
      return tb - ta;
    })
    .slice(0, 5);

  return {
    savedTotalTon: Math.round(savedTotalTon),
    freeGemsTotalTon: Math.round(freeGemsTotalTon),
    topFreeGem,
    sniperFreeCount,
    sniperFragmentCount,
    sniperTotalCount,
    bidDropsCount: fragmentAlerts.length,
    activeAlerts,
    recentActivity,
  };
}
