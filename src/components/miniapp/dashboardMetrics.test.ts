import test from 'node:test';
import assert from 'node:assert/strict';
import type { MiniAppState } from '../../api';
import {
  computePlanUsdt,
  computePortfolioMetrics,
  getTimeOfDayGreeting,
  sortFreeGems,
} from './dashboardMetrics.ts';

function makeBaseState(overrides: Partial<MiniAppState> = {}): MiniAppState {
  return {
    botName: 'Gem Hunter',
    botUsername: 'Rareusersfindbot',
    verifiedTelegram: false,
    user: {
      telegramId: '100200301',
      username: 'hunter',
      firstName: 'Alex',
      role: 'user',
      lang: 'ru',
      activeSubscription: true,
      remainingDays: 14,
      subscriptionExpiresAt: '2027-01-01T00:00:00.000Z',
      activePlanName: 'PRO · 30d',
      freeSearchesLeft: 0,
      totalSearches: 12,
    },
    personalFilter: {
      minTon: 10,
      wordsOnly: true,
      pattern: 'any',
      lengthMode: 'any',
      prefix: '',
      mask: '',
      notifyOnFind: true,
      lang: 'ru',
    },
    effectiveFilter: {
      minTon: 10,
      wordsOnly: true,
      pattern: 'any',
      lengthMode: 'any',
      prefix: '',
      mask: '',
      notifyOnFind: true,
    },
    watchlist: [],
    fragmentTracker: [],
    fragmentAlerts: [],
    transactions: [],
    referral: {
      link: 'https://t.me/Rareusersfindbot?start=ref_1',
      count: 2,
      daysEarned: 6,
      bonusDays: 3,
    },
    previewUsers: [],
    settings: {
      minTon: 10,
      wordsOnly: true,
      paywallEnabled: true,
      freeTrialSearches: 2,
    },
    tariff: null,
    tariffs: [],
    freeGems: [],
    saved: [],
    ...overrides,
  };
}

test('getTimeOfDayGreeting returns localized Apple greetings across hours', () => {
  assert.equal(getTimeOfDayGreeting(8, 'ru'), 'Доброе утро');
  assert.equal(getTimeOfDayGreeting(14, 'ru'), 'Добрый день');
  assert.equal(getTimeOfDayGreeting(20, 'ru'), 'Добрый вечер');
  assert.equal(getTimeOfDayGreeting(2, 'ru'), 'Доброй ночи');

  assert.equal(getTimeOfDayGreeting(9, 'en'), 'Good morning');
  assert.equal(getTimeOfDayGreeting(15, 'en'), 'Good afternoon');
  assert.equal(getTimeOfDayGreeting(21, 'en'), 'Good evening');
  assert.equal(getTimeOfDayGreeting(0, 'en'), 'Good night');
});

test('computePlanUsdt prefers explicit usdtPrice and derives fallback from starsPrice', () => {
  assert.equal(computePlanUsdt({ usdtPrice: 4.5, starsPrice: 150 }), 4.5);
  assert.equal(computePlanUsdt({ usdtPrice: undefined, starsPrice: 150 }), 3);
  assert.equal(computePlanUsdt({ usdtPrice: 0, starsPrice: 10 }), 0.5);
});

test('sortFreeGems sorts accurately by TON, recent, and length', () => {
  const gems: MiniAppState['freeGems'] = [
    {
      username: 'auroralux',
      estimateTon: 18,
      isWord: false,
      status: 'free',
      confirmed: true,
      skipped: false,
      note: 'Brandable',
      checkedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      username: 'belto',
      estimateTon: 45,
      isWord: true,
      status: 'free',
      confirmed: true,
      skipped: false,
      note: 'Top word',
      checkedAt: '2026-12-02T10:00:00.000Z',
    },
    {
      username: 'komet',
      estimateTon: 28,
      isWord: true,
      status: 'free',
      confirmed: true,
      skipped: false,
      note: 'Short 5L',
      checkedAt: '2026-12-03T10:00:00.000Z',
    },
  ];

  assert.deepEqual(
    sortFreeGems(gems, 'ton').map((g) => g.username),
    ['belto', 'komet', 'auroralux'],
  );
  assert.deepEqual(
    sortFreeGems(gems, 'recent').map((g) => g.username),
    ['komet', 'belto', 'auroralux'],
  );
  assert.deepEqual(
    sortFreeGems(gems, 'length').map((g) => g.username),
    ['belto', 'komet', 'auroralux'],
  );
});

test('computePortfolioMetrics aggregates only real totals and alerts', () => {
  const state = makeBaseState({
    saved: [
      {
        username: 'belto',
        link: 'https://t.me/belto',
        estimateTon: 42,
        createdAt: '2026-12-02T12:00:00.000Z',
      },
      {
        username: 'novapay',
        link: 'https://t.me/novapay',
        estimateTon: null,
        createdAt: '2026-12-01T12:00:00.000Z',
      },
    ],
    freeGems: [
      {
        username: 'komet',
        estimateTon: 25,
        isWord: true,
        status: 'free',
        confirmed: true,
        skipped: false,
        note: 'Word',
        checkedAt: '2026-12-03T10:00:00.000Z',
      },
      {
        username: 'solaris',
        estimateTon: 60,
        isWord: true,
        status: 'free',
        confirmed: true,
        skipped: false,
        note: 'Rare',
        checkedAt: '2026-12-03T09:00:00.000Z',
      },
    ],
    watchlist: [
      {
        id: 'w1',
        username: 'music',
        ownerTelegramId: '100200301',
        lastStatus: 'free',
        lastPriceTon: 120,
        lastCheckedAt: '2026-12-04T08:00:00.000Z',
        notifiedAt: null,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
      {
        id: 'w2',
        username: 'alpha',
        ownerTelegramId: '100200301',
        lastStatus: 'fragment',
        lastPriceTon: 95,
        lastCheckedAt: '2026-12-03T08:00:00.000Z',
        notifiedAt: null,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ],
    fragmentAlerts: [
      {
        id: 'fa1',
        username: 'alpha',
        previousPriceTon: 120,
        currentPriceTon: 95,
        dropPercent: 21,
        recordedAt: '2026-12-04T07:00:00.000Z',
      },
    ],
  });

  const metrics = computePortfolioMetrics(state);
  assert.equal(metrics.savedTotalTon, 42);
  assert.equal(metrics.freeGemsTotalTon, 85);
  assert.equal(metrics.topFreeGem?.username, 'solaris');
  assert.equal(metrics.sniperFreeCount, 1);
  assert.equal(metrics.sniperFragmentCount, 1);
  assert.equal(metrics.sniperTotalCount, 2);
  assert.equal(metrics.bidDropsCount, 1);
  assert.equal(metrics.activeAlerts.length, 2);
  assert.equal(metrics.activeAlerts[0]?.kind, 'sniper_free');
  assert.equal(metrics.activeAlerts[1]?.kind, 'bid_drop');
  assert.ok(metrics.recentActivity.length >= 3);
});
