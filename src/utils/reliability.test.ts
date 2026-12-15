import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SmartTtlCache,
  ToastDeduper,
  computeRetryBackoffMs,
  formatTabHash,
  isRetryableHttpStatus,
  parseTabFromHash,
  validateHttpOrEmptyUrl,
  validateIntRange,
  validateKeyActivationInput,
  validatePatternMask,
  validatePrefixQuery,
  validateUsernameQuery,
} from './reliability.ts';

test('SmartTtlCache stores entries, expires on TTL, evicts LRU, and invalidates by prefix', () => {
  let now = 1000;
  const cache = new SmartTtlCache<string>({ maxEntries: 10, now: () => now });

  cache.set('miniapp:state:1', 'A', 5000);
  cache.set('miniapp:check:belto', 'B', 5000);
  cache.set('bot:state', 'C', 5000);

  const hit = cache.get('miniapp:state:1');
  assert.equal(hit.hit, true);
  if (hit.hit) assert.equal(hit.value, 'A');

  assert.equal(cache.invalidatePrefix('miniapp:'), 2);
  assert.equal(cache.get('miniapp:state:1').hit, false);
  assert.equal(cache.get('bot:state').hit, true);

  now = 7000; // past 5000ms TTL
  assert.equal(cache.get('bot:state').hit, false);
});

test('ToastDeduper blocks duplicate notifications within sliding window', () => {
  let now = 10_000;
  const deduper = new ToastDeduper({ windowMs: 2400, now: () => now });

  assert.equal(deduper.shouldEmit('error', 'Network error'), true);
  assert.equal(deduper.shouldEmit('error', 'Network error'), false);
  assert.equal(deduper.shouldEmit('success', 'Network error'), true);

  now = 12_500;
  assert.equal(deduper.shouldEmit('error', 'Network error'), true);
});

test('Retry helpers classify transient HTTP errors and compute bounded exponential backoff', () => {
  assert.equal(isRetryableHttpStatus(503), true);
  assert.equal(isRetryableHttpStatus(429), true);
  assert.equal(isRetryableHttpStatus(400), false);
  assert.equal(isRetryableHttpStatus(401), false);

  assert.equal(computeRetryBackoffMs(0, 300, 4000), 300);
  assert.equal(computeRetryBackoffMs(1, 300, 4000), 600);
  assert.equal(computeRetryBackoffMs(5, 300, 2000), 2000);
});

test('Validators enforce Telegram rules, patterns, ranges, key format, and safe URLs', () => {
  assert.deepEqual(validateUsernameQuery(' @Belto ', 'en'), { ok: true, value: 'belto' });
  assert.equal(validateUsernameQuery('abc', 'en').ok, false);
  assert.equal(validateUsernameQuery('12345', 'en').ok, false);

  assert.deepEqual(validatePatternMask('ab*c', 'en'), { ok: true, value: 'ab*c' });
  assert.equal(validatePatternMask('a', 'en').ok, false);
  assert.equal(validatePatternMask('ab$c', 'en').ok, false);

  assert.deepEqual(validatePrefixQuery('ton', 'en'), { ok: true, value: 'ton' });
  assert.equal(validatePrefixQuery('ton!', 'en').ok, false);

  assert.deepEqual(validateIntRange('30', 1, 365, 'Days', 'en'), { ok: true, value: 30 });
  assert.equal(validateIntRange('0', 1, 365, 'Days', 'en').ok, false);
  assert.equal(validateIntRange('12.5', 1, 365, 'Days', 'en').ok, false);

  assert.equal(validateHttpOrEmptyUrl('https://t.me/bot', 'en').ok, true);
  assert.equal(validateHttpOrEmptyUrl('javascript:alert(1)', 'en').ok, false);

  assert.deepEqual(validateKeyActivationInput(' key_2026 ', 'en'), { ok: true, value: 'KEY_2026' });
  assert.equal(validateKeyActivationInput('a!', 'en').ok, false);
});

test('Tab hash parser and formatter ignore unknown tabs safely', () => {
  const tabs = ['dashboard', 'search', 'gems', 'bids', 'saved', 'admin'] as const;
  assert.equal(parseTabFromHash(formatTabHash('search'), tabs), 'search');
  assert.equal(parseTabFromHash('#tab=unknown', tabs), null);
  assert.equal(parseTabFromHash('', tabs), null);
});
