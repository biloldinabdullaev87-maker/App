import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStore } from './seed.ts';
import {
  hasActiveSubscription,
  parseBulkPackLines,
  processBotInput,
  processSuccessfulPayment,
  saveUsernameRecord,
} from './engine.ts';
import { escapeTelegramHtml, toBoldItalicHtml } from './formatter.ts';

test('toBoldItalicHtml wraps text in <b><i> and escapes HTML chars', () => {
  const html = toBoldItalicHtml('Привет <user> & @test');
  assert.equal(html, '<b><i>Привет &lt;user&gt; &amp; @test</i></b>');
  assert.equal(escapeTelegramHtml('a<b>c'), 'a&lt;b&gt;c');
});

test('/find without query emits run_live_find with animated searching + "не найдено в пачке" fallback', () => {
  const store = createInitialStore();
  const res = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find',
  });

  assert.equal(res.actions.length, 1);
  const action = res.actions[0];
  assert.equal(action.type, 'run_live_find');
  if (action.type === 'run_live_find') {
    assert.equal(action.searchingText, 'Ищу, это займёт до 20 секунд…');
    assert.equal(
      action.searchingHtml,
      '<b><i>Ищу, это займёт до 20 секунд…</i></b>',
    );
    assert.equal(action.missText, 'не найдено в пачке');
    assert.equal(action.missHtml, '<b><i>не найдено в пачке</i></b>');
  }
});

test('/find <query> deletes searching message on match and sends bold-italic cards', () => {
  const store = createInitialStore();
  const res = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find @belto',
  });

  assert.equal(res.actions.length, 1);
  const action = res.actions[0];
  assert.equal(action.type, 'send_searching_then_resolve');
  if (action.type === 'send_searching_then_resolve') {
    assert.equal(action.onMatch, 'delete_and_send');
    assert.equal(action.found, true);
    assert.ok(action.cards && action.cards.length >= 1);
    assert.match(action.cards[0].html, /<code>@belto<\/code>/);
    assert.match(action.cards[0].html, /<blockquote>.*<\/blockquote>/s);
  }
});

test('/find <query> edits searching message to "не найдено в пачке" when nothing found', () => {
  const store = createInitialStore();
  const res = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find unknown_zzz_999',
  });

  assert.equal(res.actions.length, 1);
  const action = res.actions[0];
  assert.equal(action.type, 'send_searching_then_resolve');
  if (action.type === 'send_searching_then_resolve') {
    assert.equal(action.onMiss, 'edit_message');
    assert.equal(action.found, false);
    assert.equal(action.missHtml, '<b><i>не найдено в пачке</i></b>');
  }
});

test('unpaid user is blocked on /find and /check with formatted paywall', () => {
  const store = createInitialStore();
  const res = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    text: '/find',
  });

  assert.equal(res.actions.length, 1);
  const action = res.actions[0];
  assert.equal(action.type, 'send_message');
  if (action.type === 'send_message') {
    assert.match(action.html, /<b>.*платный.*<\/b>\n<blockquote>.*<\/blockquote>/s);
    assert.ok(action.buttons && action.buttons.length > 0);
  }
  assert.equal(res.store.logs[0].accessType, 'denied');
});

test('/check validates 5 to 8 Latin letters and blocks invalid input like bel1o', () => {
  const store = createInitialStore();
  const bad = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/check bel1o',
  });
  assert.equal(bad.actions[0].type, 'send_message');
  if (bad.actions[0].type === 'send_message') {
    assert.match(bad.actions[0].html, /5–8 латинских букв/);
  }

  const good = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/check aurora',
  });
  assert.equal(good.actions[0].type, 'run_live_check');
});

test('/auto and /settings report real interval and saveUsernameRecord marks taken', () => {
  const store = createInitialStore();
  const setRes = processBotInput(store, {
    telegramId: '100200300',
    username: 'owner_admin',
    firstName: 'Владелец',
    callbackData: 'set:interval:5',
  });
  assert.equal(setRes.store.settings.autoIntervalMinutes, 5);

  const autoRes = processBotInput(setRes.store, {
    telegramId: '100200300',
    username: 'owner_admin',
    firstName: 'Владелец',
    text: '/auto',
  });
  assert.equal(autoRes.store.settings.autoEnabled, true);
  if (autoRes.actions[0].type === 'send_message') {
    assert.match(autoRes.actions[0].text, /каждые 5 мин/);
  }

  const saved = saveUsernameRecord(autoRes.store, {
    username: 'belto',
    telegramId: '100200300',
  });
  assert.equal(saved.alreadySaved, false);
  const checkRow = saved.store.checks.find((c) => c.username === 'belto');
  assert.equal(checkRow?.status, 'taken');
});

test('/activate and Telegram Stars payments (25 ⭐/week and 150 ⭐/month) unlock paid user', () => {
  const store = createInitialStore();
  assert.equal(store.tariffs.length, 2);
  assert.equal(store.tariffs[0].id, 'plan_week');
  assert.equal(store.tariffs[0].starsPrice, 25);
  assert.equal(store.tariffs[0].durationDays, 7);
  assert.equal(store.tariffs[1].id, 'plan_month');
  assert.equal(store.tariffs[1].starsPrice, 150);
  assert.equal(store.tariffs[1].durationDays, 30);

  const now = new Date('2026-12-11T12:00:00.000Z');
  const activated = processBotInput(
    store,
    {
      telegramId: '100200302',
      username: 'guest_user',
      firstName: 'Марина',
      text: '/activate PACK-30D-FREE',
    },
    now,
  );
  const u1 = activated.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(u1 && hasActiveSubscription(u1, now));

  const paidWeek = processSuccessfulPayment(store, '100200302', 'plan_week', now);
  const uWeek = paidWeek.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(uWeek && uWeek.starsSpent === 25 && hasActiveSubscription(uWeek, now));

  const paidMonth = processSuccessfulPayment(store, '100200302', 'plan_month', now);
  const u2 = paidMonth.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(u2 && u2.starsSpent === 150);
});

test('admin /grant, /genkey custom duration, and /revoke manage any subscription and /app returns Mini App button', () => {
  const store = createInitialStore();
  const now = new Date('2026-12-11T12:00:00.000Z');

  const genKeyRes = processBotInput(
    store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/genkey 14 3',
    },
    now,
  );
  assert.equal(genKeyRes.store.keys[0].durationDays, 14);
  assert.equal(genKeyRes.store.keys[0].maxUses, 3);

  const grantedByHandle = processBotInput(
    genKeyRes.store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/grant @guest_user навсегда VIP-Доступ',
    },
    now,
  );
  const guest = grantedByHandle.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(guest && hasActiveSubscription(guest, now));
  assert.equal(guest?.activePlanName, 'VIP-Доступ');
  assert.equal(guest?.starsSpent, 0);

  const grantedNewId = processBotInput(
    grantedByHandle.store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/grant 777888999 14',
    },
    now,
  );
  const newUser = grantedNewId.store.users.find((u) => u.telegramId === '777888999');
  assert.ok(newUser && hasActiveSubscription(newUser, now));

  const revoked = processBotInput(
    grantedNewId.store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/revoke @guest_user',
    },
    now,
  );
  const guestAfter = revoked.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(guestAfter && !hasActiveSubscription(guestAfter, now));

  const appRes = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/app',
    miniAppUrl: 'https://example.com',
  });
  assert.equal(appRes.actions[0].type, 'send_message');
  if (appRes.actions[0].type === 'send_message') {
    assert.equal(
      appRes.actions[0].buttons?.[0]?.[0]?.webAppUrl,
      'https://example.com/miniapp',
    );
  }

  const privateAppRes = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/app',
    miniAppUrl: 'https://ais-dev-demo-123.europe-west1.run.app/miniapp',
  });
  assert.equal(privateAppRes.actions[0].type, 'send_message');
  if (privateAppRes.actions[0].type === 'send_message') {
    const allButtons = privateAppRes.actions[0].buttons?.flat() || [];
    assert.equal(allButtons.some((b) => Boolean(b.webAppUrl)), false);
    assert.equal(allButtons.some((b) => b.callbackData === 'cmd:find'), true);
  }
});

test('bulk pack parser handles CSV semicolon exports', () => {
  const csvEntries = parseBulkPackLines(
    'username;channel_id;link;estimate_ton;created_at\ngem_name;991122;t.me/gem_name;35;2026-12-12',
    'CSV',
  );
  assert.equal(csvEntries.length, 1);
  assert.equal(csvEntries[0].displayValue, '@gem_name');
  assert.equal(csvEntries[0].estimateTon, 35);
});

test('autoPromoteFirstRealUser promotes first real owner only, leaving next user paywalled', () => {
  const store = createInitialStore();
  store.settings.freeTrialSearches = 0;
  const first = processBotInput(store, {
    telegramId: '7652942712',
    username: 'Dukmy',
    firstName: 'Owner',
    text: '/find @belto',
    autoPromoteFirstRealUser: true,
  });
  const owner = first.store.users.find((u) => u.telegramId === '7652942712');
  assert.equal(owner?.role, 'admin');
  assert.equal(first.actions[0].type, 'send_searching_then_resolve');

  const second = processBotInput(first.store, {
    telegramId: '888999111',
    username: 'regular_buyer',
    firstName: 'Buyer',
    text: '/find',
    autoPromoteFirstRealUser: true,
  });
  const buyer = second.store.users.find((u) => u.telegramId === '888999111');
  assert.equal(buyer?.role, 'user');
  assert.equal(second.actions[0].type, 'send_message');
});

test('referral system links friend via /start ref_<id>, awards +3 days once on payment, and shows /ref link', () => {
  const store = createInitialStore();
  const now = new Date('2026-12-11T12:00:00.000Z');
  const referrerBefore = store.users.find((u) => u.telegramId === '100200301');
  assert.ok(referrerBefore?.subscriptionExpiresAt);
  const prevExpiryMs = new Date(referrerBefore.subscriptionExpiresAt).getTime();

  // Friend joins via referral link
  const joined = processBotInput(
    store,
    {
      telegramId: '555666777',
      username: 'new_friend',
      firstName: 'Иван',
      text: '/start ref_100200301',
      botUsername: 'Rareusersfindbot',
    },
    now,
  );
  const friend = joined.store.users.find((u) => u.telegramId === '555666777');
  assert.equal(friend?.referredBy, '100200301');

  // Self-referral ignored
  const selfRef = processBotInput(
    joined.store,
    {
      telegramId: '555000111',
      username: 'self_user',
      firstName: 'Сам',
      text: '/start ref_555000111',
    },
    now,
  );
  assert.equal(
    selfRef.store.users.find((u) => u.telegramId === '555000111')?.referredBy,
    null,
  );

  // Friend pays for 25 ⭐ week plan -> referrer gets +3 days and notify_user
  const paid = processSuccessfulPayment(
    joined.store,
    '555666777',
    'plan_week',
    now,
  );
  const referrerAfter = paid.store.users.find(
    (u) => u.telegramId === '100200301',
  );
  assert.equal(referrerAfter?.referralCount, 1);
  assert.equal(referrerAfter?.referralDaysEarned, 3);
  const newExpiryMs = new Date(referrerAfter!.subscriptionExpiresAt!).getTime();
  assert.equal(newExpiryMs - prevExpiryMs, 3 * 86_400_000);
  const notifyAction = paid.actions.find((a) => a.type === 'notify_user');
  assert.ok(notifyAction && notifyAction.type === 'notify_user');
  assert.equal(notifyAction.telegramId, '100200301');

  // Second payment does NOT re-reward referrer
  const secondPaid = processSuccessfulPayment(
    paid.store,
    '555666777',
    'plan_week',
    now,
  );
  assert.equal(
    secondPaid.store.users.find((u) => u.telegramId === '100200301')
      ?.referralDaysEarned,
    3,
  );

  // /ref displays referral link
  const refCmd = processBotInput(
    secondPaid.store,
    {
      telegramId: '100200301',
      username: 'alex_client',
      firstName: 'Алексей',
      text: '/ref',
      botUsername: 'Rareusersfindbot',
    },
    now,
  );
  assert.equal(refCmd.actions[0].type, 'send_message');
  if (refCmd.actions[0].type === 'send_message') {
    assert.match(
      refCmd.actions[0].text,
      /https:\/\/t\.me\/Rareusersfindbot\?start=ref_100200301/,
    );
  }
});

test('personal /filters persist per user and propagate to /find', () => {
  const store = createInitialStore();
  const patRes = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    callbackData: 'flt:pat:palindrome',
  });
  const tonRes = processBotInput(patRes.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    callbackData: 'flt:ton:20',
  });
  const prefRes = processBotInput(tonRes.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/filters ba',
  });

  const findRes = processBotInput(prefRes.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find',
  });
  assert.equal(findRes.actions[0].type, 'run_live_find');
  if (findRes.actions[0].type === 'run_live_find') {
    assert.equal(findRes.actions[0].minTon, 20);
    assert.equal(findRes.actions[0].pattern, 'palindrome');
    assert.equal(findRes.actions[0].prefix, 'ba');
  }
});

test('findUsersNeedingRenewalReminder and /broadcast target accurate user groups', async () => {
  const { findUsersNeedingRenewalReminder, selectBroadcastTargets } =
    await import('./engine.ts');
  const store = createInitialStore();
  const now = new Date('2026-12-11T12:00:00.000Z');
  const alex = store.users.find((u) => u.telegramId === '100200301')!;
  alex.subscriptionExpiresAt = new Date(
    now.getTime() + 12 * 3_600_000,
  ).toISOString();

  const due = findUsersNeedingRenewalReminder(store, now);
  assert.equal(due.length, 1);
  assert.equal(due[0].telegramId, '100200301');

  // Once marked sent for this expiry, it is not triggered again
  alex.renewalReminderSentForExpiry = alex.subscriptionExpiresAt;
  assert.equal(findUsersNeedingRenewalReminder(store, now).length, 0);

  assert.equal(selectBroadcastTargets(store, 'subscribed', now).length, 2);
  assert.equal(selectBroadcastTargets(store, 'unsubscribed', now).length, 1);

  const bcast = processBotInput(
    store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/broadcast Важное обновление фильтра!',
    },
    now,
  );
  const notifies = bcast.actions.filter((a) => a.type === 'notify_user');
  assert.equal(notifies.length, 2);
});

test('lock: callback marks username locked+skipped and reflects in /stats', () => {
  const store = createInitialStore();
  const res = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    callbackData: 'lock:belto',
  });

  const rec = res.store.checks.find((c) => c.username === 'belto');
  assert.equal(rec?.status, 'locked');
  assert.equal(rec?.skipped, true);
  assert.equal(res.actions[0].type, 'edit_message');
  if (res.actions[0].type === 'edit_message') {
    assert.match(res.actions[0].text, /ограниченный Telegram/);
    const flatButtons = res.actions[0].buttons?.flat() || [];
    assert.ok(flatButtons.some((b) => b.callbackData === 'cmd:find'));
  }

  const statsRes = processBotInput(res.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/stats',
  });
  assert.equal(statsRes.actions[0].type, 'send_message');
  if (statsRes.actions[0].type === 'send_message') {
    assert.match(statsRes.actions[0].text, /Ограничено в ТГ: 1/);
  }
});

test('/admin interactive button panel lets admin grant/revoke subscriptions and notify user', () => {
  const store = createInitialStore();
  const now = new Date('2026-12-11T12:00:00.000Z');

  // Non-admin cannot open /admin
  const denied = processBotInput(
    store,
    {
      telegramId: '100200302',
      username: 'guest_user',
      firstName: 'Марина',
      text: '/admin',
    },
    now,
  );
  assert.equal(denied.actions[0].type, 'send_message');
  if (denied.actions[0].type === 'send_message') {
    assert.match(denied.actions[0].text, /только администратору/);
  }

  // Admin /start includes admin button
  const startAdmin = processBotInput(
    store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/start',
    },
    now,
  );
  if (startAdmin.actions[0].type === 'send_message') {
    assert.ok(
      startAdmin.actions[0].buttons?.flat().some((b) => b.callbackData === 'cmd:admin'),
    );
  }

  // /admin lists non-admin users with adm:user: buttons
  const panel = processBotInput(
    store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      text: '/admin',
    },
    now,
  );
  assert.equal(panel.actions[0].type, 'send_message');
  if (panel.actions[0].type === 'send_message') {
    const userBtn = panel.actions[0].buttons
      ?.flat()
      .find((b) => b.callbackData === 'adm:user:100200302');
    assert.ok(userBtn);
  }

  // Tap adm:grant:100200302:30 -> grants subscription, edits admin card, and sends notify_user to guest
  const granted = processBotInput(
    panel.store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      callbackData: 'adm:grant:100200302:30',
    },
    now,
  );
  const guest = granted.store.users.find((u) => u.telegramId === '100200302');
  assert.ok(guest && hasActiveSubscription(guest, now));
  assert.equal(granted.actions[0].type, 'edit_message');
  const notify = granted.actions.find((a) => a.type === 'notify_user');
  assert.ok(notify && notify.type === 'notify_user');
  assert.equal(notify.telegramId, '100200302');
  assert.match(notify.text, /выдана бесплатная подписка/);

  // Tap adm:key:7 -> creates single-use key
  const keyRes = processBotInput(
    granted.store,
    {
      telegramId: '100200300',
      username: 'owner_admin',
      firstName: 'Владелец',
      callbackData: 'adm:key:7',
    },
    now,
  );
  assert.equal(keyRes.store.keys.length, store.keys.length + 1);
  assert.equal(keyRes.store.keys[0].durationDays, 7);
});

test('auto-trial grants 1 free search or 24h unlimited trial to new users', () => {
  const store1 = createInitialStore();
  const now = new Date('2026-12-12T10:00:00.000Z');
  const firstFind = processBotInput(
    store1,
    {
      telegramId: '991100221',
      username: 'newbie1',
      firstName: 'Новичок',
      text: '/find',
    },
    now,
  );
  assert.equal(firstFind.actions[0].type, 'run_live_find');
  const newbie1 = firstFind.store.users.find((u) => u.telegramId === '991100221');
  assert.equal(newbie1?.freeSearchesLeft, 0);

  const secondFind = processBotInput(
    firstFind.store,
    {
      telegramId: '991100221',
      username: 'newbie1',
      firstName: 'Новичок',
      text: '/find',
    },
    now,
  );
  assert.equal(secondFind.actions[0].type, 'send_message');

  // 24h unlimited trial mode
  const store24 = createInitialStore();
  store24.settings.autoTrialHours = 24;
  store24.settings.freeTrialSearches = 0;
  const start24 = processBotInput(
    store24,
    {
      telegramId: '991100222',
      username: 'newbie24',
      firstName: 'Триал24',
      text: '/start',
    },
    now,
  );
  const newbie24 = start24.store.users.find((u) => u.telegramId === '991100222')!;
  assert.equal(hasActiveSubscription(newbie24, now), true);
  assert.equal(
    Math.round(
      (new Date(newbie24.subscriptionExpiresAt!).getTime() - now.getTime()) /
        3_600_000,
    ),
    24,
  );
  if (start24.actions[0].type === 'send_message') {
    assert.match(start24.actions[0].text, /24 ч/);
  }
});

test('smart masks (/filters -io, k*m*t) and doubles pattern propagate to /find and /export produces txt document', () => {
  const store = createInitialStore();
  const masked = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/filters -io',
  });
  const doubled = processBotInput(masked.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    callbackData: 'flt:pat:doubles',
  });
  const findRes = processBotInput(doubled.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find',
  });
  assert.equal(findRes.actions[0].type, 'run_live_find');
  if (findRes.actions[0].type === 'run_live_find') {
    assert.equal(findRes.actions[0].mask, '***io');
    assert.equal(findRes.actions[0].pattern, 'doubles');
  }

  const expRes = processBotInput(doubled.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/export',
  });
  assert.equal(expRes.actions[0].type, 'send_document');
  if (expRes.actions[0].type === 'send_document') {
    assert.match(expRes.actions[0].filename, /^gems-pack-\d{4}-\d{2}-\d{2}\.txt$/);
    assert.match(expRes.actions[0].content, /@/);
  }
});

test('Sniper watchlist (/watch, /watchlist, /unwatch) and CryptoBot callbacks work end-to-end', () => {
  const store = createInitialStore();
  const baseWatchCount = store.watchlist?.length || 0;
  const wAdd = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/watch belto',
  });
  assert.equal(wAdd.store.watchlist?.length, baseWatchCount + 1);
  assert.ok(wAdd.store.watchlist?.some((w) => w.username === 'belto'));
  assert.ok(wAdd.actions.some((a) => a.type === 'watch_check_now'));

  const wList = processBotInput(wAdd.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/watchlist',
  });
  assert.equal(wList.actions[0].type, 'send_message');
  if (wList.actions[0].type === 'send_message') {
    assert.match(wList.actions[0].text, /@belto/);
  }

  const wDel = processBotInput(wAdd.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/unwatch belto',
  });
  assert.equal(wDel.store.watchlist?.length, baseWatchCount);

  const buyRes = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    text: '/buy',
  });
  assert.equal(buyRes.actions[0].type, 'send_message');
  if (buyRes.actions[0].type === 'send_message') {
    const flat = buyRes.actions[0].buttons?.flat() || [];
    assert.ok(flat.some((b) => b.callbackData === 'pay:plan_week'));
    assert.ok(flat.some((b) => b.callbackData === 'cpay:plan_week'));
  }

  const cpayRes = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    callbackData: 'cpay:plan_week',
  });
  assert.equal(cpayRes.actions[0].type, 'create_crypto_invoice');

  const ccheckRes = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    callbackData: 'ccheck:inv_123',
  });
  assert.equal(ccheckRes.actions[0].type, 'check_crypto_invoice');
});

test('plain text and /ask trigger ai_chat_reply, and flt:len:6 persists to /find', () => {
  const store = createInitialStore();
  const plainRes = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    text: 'Какая разница между 5 и 6 буквенным юзом?',
  });
  assert.equal(plainRes.actions[0].type, 'ai_chat_reply');

  const askRes = processBotInput(store, {
    telegramId: '100200302',
    username: 'guest_user',
    firstName: 'Марина',
    text: '/ask Объясни что такое CVCVC',
  });
  assert.equal(askRes.actions[0].type, 'ai_chat_reply');
  if (askRes.actions[0].type === 'ai_chat_reply') {
    assert.equal(askRes.actions[0].userText, 'Объясни что такое CVCVC');
  }

  const lenRes = processBotInput(store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    callbackData: 'flt:len:6',
  });
  const findRes = processBotInput(lenRes.store, {
    telegramId: '100200301',
    username: 'alex_client',
    firstName: 'Алексей',
    text: '/find',
  });
  assert.equal(findRes.actions[0].type, 'run_live_find');
  if (findRes.actions[0].type === 'run_live_find') {
    assert.equal(findRes.actions[0].lengthMode, '6');
  }
});

test('English Telegram languageCode auto-detects EN UI for /start and paywall', () => {
  const store = createInitialStore();
  store.settings.freeTrialSearches = 0;

  const enStart = processBotInput(store, {
    telegramId: '771122334',
    username: 'intl_user',
    firstName: 'John',
    languageCode: 'en',
    text: '/start',
  });
  const intlUser = enStart.store.users.find((u) => u.telegramId === '771122334');
  assert.equal(intlUser?.lang, 'en');
  assert.equal(enStart.actions[0].type, 'send_message');
  if (enStart.actions[0].type === 'send_message') {
    assert.match(enStart.actions[0].text, /Gem Hunter — rare & high-value/);
  }

  const enPaywall = processBotInput(enStart.store, {
    telegramId: '771122334',
    username: 'intl_user',
    firstName: 'John',
    languageCode: 'en',
    text: '/find',
  });
  assert.equal(enPaywall.actions[0].type, 'send_message');
  if (enPaywall.actions[0].type === 'send_message') {
    assert.match(enPaywall.actions[0].text, /Access to pack search requires a subscription/);
  }
});

