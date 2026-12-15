import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  clampInt,
  clampNumber,
  isSafeHttpUrl,
  isSyntheticSeedId,
  sanitizeAccessKeyCode,
  timingSafeCompareStrings,
  verifyCryptoBotSignature,
  verifyTelegramInitData,
} from './telegramAuth.ts';

function buildSignedInitData(
  paramsObj: Record<string, string>,
  botToken: string,
): string {
  const entries = Object.entries(paramsObj)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  const dataCheckString = entries.join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const search = new URLSearchParams(paramsObj);
  search.set('hash', hash);
  return search.toString();
}

test('verifyTelegramInitData validates signed payload within freshness window', () => {
  const botToken = '123456:TEST_TOKEN_SECRET';
  const nowMs = 1_760_000_000_000;
  const authDate = Math.floor(nowMs / 1000) - 120;
  const raw = buildSignedInitData(
    {
      auth_date: String(authDate),
      query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
      user: JSON.stringify({
        id: 778899,
        username: 'ton_hunter',
        first_name: 'Alex',
        language_code: 'ru',
        is_premium: true,
      }),
    },
    botToken,
  );

  const res = verifyTelegramInitData(raw, botToken, nowMs);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.user.id, '778899');
    assert.equal(res.user.username, 'ton_hunter');
    assert.equal(res.user.isPremium, true);
    assert.equal(res.authDate, authDate);
  }
});

test('verifyTelegramInitData rejects tampered HMAC signature and expired auth_date', () => {
  const botToken = '123456:TEST_TOKEN_SECRET';
  const nowMs = 1_760_000_000_000;
  const valid = buildSignedInitData(
    {
      auth_date: String(Math.floor(nowMs / 1000) - 30),
      user: JSON.stringify({ id: 555 }),
    },
    botToken,
  );

  const tampered = valid.replace('555', '999');
  assert.deepEqual(verifyTelegramInitData(tampered, botToken, nowMs), {
    ok: false,
    reason: 'invalid_hash',
  });

  const expired = buildSignedInitData(
    {
      auth_date: String(Math.floor(nowMs / 1000) - 90_000),
      user: JSON.stringify({ id: 555 }),
    },
    botToken,
  );
  assert.deepEqual(verifyTelegramInitData(expired, botToken, nowMs), {
    ok: false,
    reason: 'expired',
  });
});

test('verifyTelegramInitData handles malformed user JSON safely without throwing', () => {
  const botToken = '123456:TEST_TOKEN_SECRET';
  const nowMs = 1_760_000_000_000;
  const raw = buildSignedInitData(
    {
      auth_date: String(Math.floor(nowMs / 1000) - 10),
      user: '{not-valid-json',
    },
    botToken,
  );
  assert.deepEqual(verifyTelegramInitData(raw, botToken, nowMs), {
    ok: false,
    reason: 'malformed',
  });
});

test('verifyCryptoBotSignature and timingSafeCompareStrings match valid signatures and reject forged ones', () => {
  const token = 'CRYPTO_TEST_TOKEN';
  const payload = JSON.stringify({ update_type: 'invoice_paid', payload: { invoice_id: 42 } });
  const secret = crypto.createHash('sha256').update(token).digest();
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(verifyCryptoBotSignature(payload, sig, token), true);
  assert.equal(verifyCryptoBotSignature(payload, sig.slice(0, -2) + '00', token), false);
  assert.equal(timingSafeCompareStrings('secret-key-1', 'secret-key-1'), true);
  assert.equal(timingSafeCompareStrings('secret-key-1', 'secret-key-2'), false);
  assert.equal(timingSafeCompareStrings('', 'secret-key-1'), false);
});

test('URL, numeric clamp, key code sanitizer, and synthetic ID checks enforce bounds', () => {
  assert.equal(isSafeHttpUrl('https://example.com/miniapp'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/?miniapp=1'), true);
  assert.equal(isSafeHttpUrl(''), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>1</script>'), false);

  assert.equal(clampInt('500', 1, 365, 7), 365);
  assert.equal(clampInt(-5, 1, 365, 7), 1);
  assert.equal(clampInt('nan', 1, 365, 7), 7);
  assert.equal(clampNumber('0.001', 0.01, 1000, 1), 0.01);

  assert.equal(sanitizeAccessKeyCode('  vip-2026_ok '), 'VIP-2026_OK');
  assert.equal(sanitizeAccessKeyCode('bad key!'), null);
  assert.equal(sanitizeAccessKeyCode('ab'), null);

  assert.equal(isSyntheticSeedId('100200300'), true);
  assert.equal(isSyntheticSeedId('999999999'), false);
});
