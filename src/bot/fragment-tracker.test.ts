import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStore } from './seed.ts';
import {
  findSimilarTrackedHandles,
  recordFragmentPriceSnapshot,
} from './fragment-tracker.ts';
import { detectBotLanguage, formatFragmentDropAlertMessage } from './i18n.ts';

test('recordFragmentPriceSnapshot saves history and emits bid drop alert when price falls', () => {
  const store = createInitialStore();

  const first = recordFragmentPriceSnapshot(store, {
    username: 'velio',
    priceTon: 200,
    status: 'fragment',
    now: new Date('2026-12-12T08:00:00.000Z'),
  });
  assert.equal(first.store.fragmentPriceHistory?.velio?.length, 1);
  assert.equal(first.alert, null);

  const drop = recordFragmentPriceSnapshot(first.store, {
    username: 'velio',
    priceTon: 150,
    status: 'fragment',
    now: new Date('2026-12-12T09:00:00.000Z'),
  });
  assert.equal(drop.store.fragmentPriceHistory?.velio?.length, 2);
  assert.ok(drop.alert);
  assert.equal(drop.alert?.previousPriceTon, 200);
  assert.equal(drop.alert?.currentPriceTon, 150);
  assert.equal(drop.alert?.dropPercent, 25);
});

test('recordFragmentPriceSnapshot detects underpriced similar lots and updates watchlist floor', () => {
  const store = createInitialStore();
  // Seeded velvet has length 6 & starts with "ve"; new handle "venex" shares prefix or 6-letter length
  const similar = findSimilarTrackedHandles(store, 'velora');
  assert.ok(similar.includes('velvet'));

  const compared = recordFragmentPriceSnapshot(store, {
    username: 'velora',
    priceTon: 80,
    status: 'fragment',
    now: new Date('2026-12-12T10:00:00.000Z'),
  });
  assert.ok(compared.alert);
  assert.equal(compared.alert?.similarTo, 'velvet');
  assert.ok((compared.alert?.dropPercent ?? 0) >= 20);

  // Also test watchlist floor tracking update on velvet
  const velvetDrop = recordFragmentPriceSnapshot(compared.store, {
    username: 'velvet',
    priceTon: 95,
    status: 'fragment',
    now: new Date('2026-12-12T11:00:00.000Z'),
  });
  const velvetWatch = velvetDrop.store.watchlist?.find((w) => w.username === 'velvet');
  assert.equal(velvetWatch?.lastPriceTon, 95);
  assert.equal(velvetWatch?.minPriceTon, 95);
});

test('detectBotLanguage and formatFragmentDropAlertMessage support RU and EN accurately', () => {
  assert.equal(detectBotLanguage('ru'), 'ru');
  assert.equal(detectBotLanguage('uk-UA'), 'ru');
  assert.equal(detectBotLanguage('en-US'), 'en');
  assert.equal(detectBotLanguage('de'), 'en');

  const enMsg = formatFragmentDropAlertMessage({
    lang: 'en',
    username: 'velvet',
    previousPriceTon: 135,
    currentPriceTon: 112,
    dropPercent: 17,
    similarTo: 'aurora',
  });
  assert.match(enMsg, /Fragment Bid Drop/);
  assert.match(enMsg, /-17%/);
  assert.match(enMsg, /135 TON → Now: 112 TON/);

  const ruMsg = formatFragmentDropAlertMessage({
    lang: 'ru',
    username: 'velvet',
    previousPriceTon: 135,
    currentPriceTon: 112,
    dropPercent: 17,
  });
  assert.match(ruMsg, /Падение ставки Fragment/);
});
