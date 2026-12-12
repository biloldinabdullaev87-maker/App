import { PREMIUM_WORDS, WORDS } from './finder/words.ts';
import type { BotStoreData } from './types.ts';

export function generateStandaloneBotScript(store: BotStoreData): string {
  const snapshot = {
    settings: store.settings,
    pack: store.pack,
    tariffs: store.tariffs,
    keys: store.keys,
    saved: store.saved,
  };

  return `// Автономный платный Telegram-бот «Gem Hunter 5–8 букв» (${store.settings.botName})
// Запуск: TELEGRAM_BOT_TOKEN=ваш_токен node packfind-bot.mjs
// Требуется Node.js 18+ (без сторонних зависимостей)

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ADMIN_IDS = (process.env.TELEGRAM_ADMIN_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const MINI_APP_URL = process.env.APP_URL ? process.env.APP_URL.replace(/\\/$/, '') + '/miniapp' : '';

if (!TOKEN) {
  console.error('Ошибка: задайте переменную окружения TELEGRAM_BOT_TOKEN');
  process.exit(1);
}

const API = \`https://api.telegram.org/bot\${TOKEN}\`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const WORDS = ${JSON.stringify([...WORDS, ...PREMIUM_WORDS])};
const state = ${JSON.stringify(snapshot, null, 2)};
const users = new Map();
const checked = new Map();
const seenUpdates = new Set();
const activeSearches = new Set();

const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const bi = (s) => \`<b><i>\${esc(String(s).trim())}</i></b>\`;
const norm = (s) => String(s).trim().replace(/^@+/, '').toLowerCase();
const isValid5 = (s) => /^[a-z]{5,8}$/.test(s);

const VOWELS = 'aeiou';
const RARE = 'qxzjw';
const WORD_RANK = new Map(WORDS.map((w, i) => [w, i]));
const CONS = 'bdfghklmnprstvbdlmnrst';
const PATTERNS = ['cvcvc', 'cvcvc', 'vcvcv', 'cvccv', 'cvcvcv', 'cvccvc', 'cvcvccv'];

function estimateTon(u) {
  if (!isValid5(u)) return { ton: 0, isWord: false };
  const rank = WORD_RANK.get(u);
  if (rank !== undefined) return { ton: Math.max(12, Math.round(150 - (110 * rank) / WORDS.length)), isWord: true };
  const distinct = new Set(u).size;
  if (distinct === 1) return { ton: 80, isWord: false };
  const s = [...u].map((ch) => (VOWELS.includes(ch) ? 'v' : 'c')).join('');
  let ton = s === 'cvcvc' || s === 'vcvcv' || s === 'cvcvcv' ? 14 : ['cvccv', 'cvvcv', 'cvcvv', 'vccvc', 'cvccvc'].includes(s) ? 11 : /ccc|vvv/.test(s) || !s.includes('v') ? 2 : 7;
  ton -= [...u].filter((ch) => RARE.includes(ch)).length * 4;
  if (u === [...u].reverse().join('')) ton += 6;
  if (distinct === 2) ton += 6;
  if (/(.)\\1/.test(u) && s !== 'cvccv') ton -= 2;
  return { ton: Math.max(1, ton), isWord: false };
}

function randomBrandable() {
  const pat = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
  return [...pat].map((p) => (p === 'c' ? CONS : VOWELS)[Math.floor(Math.random() * (p === 'c' ? CONS.length : VOWELS.length))]).join('');
}

async function checkOne(username) {
  const est = estimateTon(username);
  const fRes = await fetch(\`https://fragment.com/username/\${username}\`, { redirect: 'manual', headers: { 'User-Agent': UA } });
  if (fRes.status === 200) return { username, ...est, status: 'fragment', note: 'Выставлен на Fragment' };
  if (fRes.status < 300 || fRes.status >= 400) throw new Error('Fragment status ' + fRes.status);
  const tRes = await fetch(\`https://t.me/\${username}\`, { headers: { 'User-Agent': UA } });
  const html = await tRes.text();
  if (!tRes.ok || html.includes('tgme_page_title')) return { username, ...est, status: 'taken', note: 'Занят в Telegram' };
  return { username, ...est, status: 'free', note: 'Свободен, на Fragment его нет' };
}

async function tg(method, body) {
  const res = await fetch(\`\${API}/\${method}\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

function getUser(from) {
  const id = String(from.id);
  if (!users.has(id)) {
    users.set(id, {
      id,
      username: from.username || \`user_\${id}\`,
      role: ADMIN_IDS.includes(id) ? 'admin' : 'user',
      expiresAt: 0,
      freeLeft: state.settings.freeTrialSearches || 0,
    });
  }
  return users.get(id);
}

function hasAccess(user) {
  if (!state.settings.paywallEnabled || user.role === 'admin') return true;
  return user.expiresAt > Date.now();
}

async function runFindFlow(chatId) {
  if (activeSearches.has(chatId)) {
    return tg('sendMessage', { chat_id: chatId, text: bi('Поиск уже идёт, подождите…'), parse_mode: 'HTML' });
  }
  activeSearches.add(chatId);
  let waitMsgId = null;
  let stopAnim = false;
  const progress = { checked: 0 };

  try {
    const sent = await tg('sendMessage', { chat_id: chatId, text: bi(state.settings.texts.searching), parse_mode: 'HTML' });
    waitMsgId = sent?.result?.message_id ?? null;

    const animTask = (async () => {
      const frames = ['🔎', '🔍'];
      let i = 0;
      const start = Date.now();
      while (!stopAnim && waitMsgId) {
        await new Promise((r) => setTimeout(r, 1500));
        if (stopAnim) break;
        const filled = Math.min(6, Math.floor(((Date.now() - start) / 18000) * 6) + 1);
        const bar = '▰'.repeat(filled) + '▱'.repeat(6 - filled);
        await tg('sendChatAction', { chat_id: chatId, action: 'typing' });
        await tg('editMessageText', {
          chat_id: chatId,
          message_id: waitMsgId,
          text: bi(\`\${state.settings.texts.searching}\\n\${frames[i % 2]} \${bar}  проверено \${progress.checked}\`),
          parse_mode: 'HTML',
        });
        i += 1;
      }
    })();

    const found = [];
    const deadline = Date.now() + 18000;
    while (found.length < 5 && progress.checked < 12 && Date.now() < deadline) {
      const candidate = state.settings.wordsOnly || Math.random() < 0.33
        ? WORDS[Math.floor(Math.random() * WORDS.length)]
        : randomBrandable();
      if (!isValid5(candidate) || checked.has(candidate)) continue;
      const est = estimateTon(candidate);
      if (est.ton < state.settings.minTon) continue;
      try {
        const res = await checkOne(candidate);
        checked.set(candidate, res);
        progress.checked += 1;
        if (res.status === 'free') found.push(res);
      } catch {}
      await new Promise((r) => setTimeout(r, 180));
    }

    stopAnim = true;
    await animTask;

    if (found.length > 0) {
      if (waitMsgId) await tg('deleteMessage', { chat_id: chatId, message_id: waitMsgId });
      for (const item of found) {
        await tg('sendMessage', {
          chat_id: chatId,
          text: bi(\`💎 @\${item.username}\\n💰 ≈ \${item.ton} TON · \${item.isWord ? 'слово' : 'сочетание'}\\n✅ \${item.note}\`),
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: {
            inline_keyboard: [
              [{ text: '💎 Сохранить', callback_data: \`save:\${item.username}\` }, { text: '⏭ Пропустить', callback_data: \`skip:\${item.username}\` }],
              [{ text: '🔗 Открыть t.me', url: \`https://t.me/\${item.username}\` }],
            ],
          },
        });
      }
    } else if (waitMsgId) {
      await tg('editMessageText', {
        chat_id: chatId,
        message_id: waitMsgId,
        text: bi(state.settings.texts.notFound),
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '🔄 Искать ещё', callback_data: 'cmd:find' }]] },
      });
    }
  } finally {
    stopAnim = true;
    activeSearches.delete(chatId);
  }
}

async function handleMessage(msg) {
  if (!msg.text || !msg.from) return;
  const chatId = msg.chat.id;
  const user = getUser(msg.from);
  if (!msg.text.startsWith('/')) {
    return tg('sendMessage', { chat_id: chatId, text: bi('Напишите /find для поиска или /help для списка команд.'), parse_mode: 'HTML' });
  }
  const [rawCmd, ...rest] = msg.text.trim().split(/\\s+/);
  const cmd = rawCmd.split('@')[0].toLowerCase();
  const arg = norm(rest[0] || '');

  if (cmd === '/start') {
    const markup = MINI_APP_URL
      ? { inline_keyboard: [[{ text: '📱 Открыть Mini App', web_app: { url: MINI_APP_URL } }]] }
      : undefined;
    return tg('sendMessage', { chat_id: chatId, text: bi(state.settings.texts.welcome), parse_mode: 'HTML', ...(markup ? { reply_markup: markup } : {}) });
  }
  if (cmd === '/app' || cmd === '/miniapp') {
    if (!MINI_APP_URL) return tg('sendMessage', { chat_id: chatId, text: bi('Задайте APP_URL с HTTPS-адресом Mini App в переменных окружения.'), parse_mode: 'HTML' });
    return tg('sendMessage', { chat_id: chatId, text: bi('Нажмите кнопку ниже, чтобы открыть Mini App:'), parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '📱 Открыть Mini App', web_app: { url: MINI_APP_URL } }]] } });
  }
  if (cmd === '/help') return tg('sendMessage', { chat_id: chatId, text: bi(state.settings.texts.help), parse_mode: 'HTML' });

  if (cmd === '/buy') {
    const active = state.tariffs.filter((t) => t.active);
    const list = active.map((t) => \`• \${t.name} — \${t.starsPrice} ⭐\`).join('\\n');
    const inline_keyboard = active.map((t) => [{ text: \`\${t.name} — \${t.starsPrice} ⭐\`, callback_data: \`pay:\${t.id}\` }]);
    return tg('sendMessage', { chat_id: chatId, text: bi(\`Подписка:\\n\\n\${list}\`), parse_mode: 'HTML', reply_markup: { inline_keyboard } });
  }

  if (cmd === '/grant' && user.role === 'admin') {
    const targetArg = (rest[0] || '').trim();
    const days = Math.max(1, Number(rest[1]) || 30);
    if (!targetArg) return tg('sendMessage', { chat_id: chatId, text: bi('Формат: /grant @username 30 или /grant ID 30'), parse_mode: 'HTML' });
    const cleanHandle = norm(targetArg);
    let target = [...users.values()].find((u) => u.id === targetArg || norm(u.username) === cleanHandle);
    if (!target && /^\\d{4,}$/.test(targetArg)) {
      target = { id: targetArg, username: 'id_' + targetArg, role: 'user', expiresAt: 0, freeLeft: 0 };
      users.set(targetArg, target);
    }
    if (!target) return tg('sendMessage', { chat_id: chatId, text: bi('Пользователь ещё не писал боту. Укажите числовой Telegram ID.'), parse_mode: 'HTML' });
    target.expiresAt = Math.max(Date.now(), target.expiresAt) + days * 86400000;
    return tg('sendMessage', { chat_id: chatId, text: bi(\`🎁 Бесплатная подписка выдана @\${target.username} на \${days} дн.\`), parse_mode: 'HTML' });
  }

  if (cmd === '/revoke' && user.role === 'admin') {
    const targetArg = (rest[0] || '').trim();
    const cleanHandle = norm(targetArg);
    const target = [...users.values()].find((u) => u.id === targetArg || norm(u.username) === cleanHandle);
    if (!target) return tg('sendMessage', { chat_id: chatId, text: bi('Пользователь не найден.'), parse_mode: 'HTML' });
    target.expiresAt = 0;
    return tg('sendMessage', { chat_id: chatId, text: bi(\`Подписка @\${target.username} отозвана.\`), parse_mode: 'HTML' });
  }

  if (cmd === '/activate') {
    const key = state.keys.find((k) => k.code.toUpperCase() === arg.toUpperCase() && k.active && k.usedCount < k.maxUses);
    if (!key) return tg('sendMessage', { chat_id: chatId, text: bi('Ключ не найден или исчерпан.'), parse_mode: 'HTML' });
    key.usedCount += 1;
    user.expiresAt = Math.max(Date.now(), user.expiresAt) + key.durationDays * 86400000;
    return tg('sendMessage', { chat_id: chatId, text: bi(\`\${state.settings.texts.activated} (\${key.tariffName})\`), parse_mode: 'HTML' });
  }

  if (cmd === '/find') {
    if (!hasAccess(user)) {
      if (user.freeLeft > 0) user.freeLeft -= 1;
      else return tg('sendMessage', { chat_id: chatId, text: bi(state.settings.texts.paywall), parse_mode: 'HTML' });
    }
    return runFindFlow(chatId);
  }

  if (cmd === '/check') {
    if (!isValid5(arg)) return tg('sendMessage', { chat_id: chatId, text: bi('Напишите юз из 5 латинских букв: /check belto'), parse_mode: 'HTML' });
    if (!hasAccess(user)) return tg('sendMessage', { chat_id: chatId, text: bi(state.settings.texts.paywall), parse_mode: 'HTML' });
    const wait = await tg('sendMessage', { chat_id: chatId, text: bi(\`Проверяю @\${arg}…\`), parse_mode: 'HTML' });
    const res = await checkOne(arg);
    const text = bi(\`💎 @\${res.username}\\n💰 ≈ \${res.ton} TON · \${res.isWord ? 'слово' : 'сочетание'}\\n\${res.status === 'free' ? '✅ ' : '⛔ '}\${res.note}\`);
    return tg('editMessageText', { chat_id: chatId, message_id: wait.result.message_id, text, parse_mode: 'HTML' });
  }

  return tg('sendMessage', { chat_id: chatId, text: bi(\`🤷 Не знаю такой команды.\\n\\n\${state.settings.texts.help}\`), parse_mode: 'HTML' });
}

let offset = 0;
async function poll() {
  while (true) {
    try {
      const data = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query', 'pre_checkout_query'] });
      for (const upd of data.result || []) {
        offset = upd.update_id + 1;
        if (seenUpdates.has(upd.update_id)) continue;
        seenUpdates.add(upd.update_id);
        if (upd.pre_checkout_query) await tg('answerPreCheckoutQuery', { pre_checkout_query_id: upd.pre_checkout_query.id, ok: true });
        else if (upd.message?.successful_payment) {
          const u = getUser(upd.message.from);
          const tariff = state.tariffs.find((t) => t.id === upd.message.successful_payment.invoice_payload.split(':')[1]);
          if (tariff) {
            u.expiresAt = Math.max(Date.now(), u.expiresAt) + tariff.durationDays * 86400000;
            await tg('sendMessage', { chat_id: upd.message.chat.id, text: bi(\`✅ Тариф «\${tariff.name}» активирован!\`), parse_mode: 'HTML' });
          }
        } else if (upd.message) await handleMessage(upd.message);
        else if (upd.callback_query?.data === 'cmd:find') {
          await tg('answerCallbackQuery', { callback_query_id: upd.callback_query.id });
          await runFindFlow(upd.callback_query.message.chat.id);
        } else if (upd.callback_query?.data?.startsWith('pay:')) {
          const tariff = state.tariffs.find((t) => t.id === upd.callback_query.data.slice(4));
          await tg('answerCallbackQuery', { callback_query_id: upd.callback_query.id });
          if (tariff) await tg('sendInvoice', { chat_id: upd.callback_query.message.chat.id, title: tariff.name, description: tariff.audience, payload: \`tariff:\${tariff.id}\`, currency: 'XTR', prices: [{ label: tariff.name, amount: tariff.starsPrice }] });
        }
      }
    } catch (e) {
      console.error('Polling error:', e);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

console.log('Gem Hunter PayBot запущен...');
poll();
`;
}
