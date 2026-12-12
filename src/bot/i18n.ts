import type { BotLang } from './types.ts';

const RU_CIS_PREFIXES = ['ru', 'uk', 'be', 'kk', 'ky', 'uz', 'tg', 'az', 'hy', 'ka'];

export function detectBotLanguage(languageCode?: string | null): BotLang {
  const raw = (languageCode || '').trim().toLowerCase();
  if (!raw) return 'ru';
  if (RU_CIS_PREFIXES.some((prefix) => raw === prefix || raw.startsWith(`${prefix}-`) || raw.startsWith(`${prefix}_`))) {
    return 'ru';
  }
  return 'en';
}

export function formatFragmentDropAlertMessage(opts: {
  lang: BotLang;
  username: string;
  previousPriceTon: number;
  currentPriceTon: number;
  dropPercent: number;
  similarTo?: string | null;
}): string {
  if (opts.lang === 'en') {
    const simLine = opts.similarTo
      ? `Comparable lot: @${opts.similarTo}\n`
      : '';
    return [
      `📉 Fragment Bid Drop · @${opts.username}`,
      '━━━━━━━━━━',
      `Minimum bid dropped by -${opts.dropPercent}%!`,
      `Was: ${opts.previousPriceTon} TON → Now: ${opts.currentPriceTon} TON`,
      `${simLine}Link: https://fragment.com/username/${opts.username}`,
      '━━━━━━━━━━',
      'Open Mini App (/app) to review full price history.',
    ].join('\n');
  }

  const simLine = opts.similarTo ? `Похожий лот: @${opts.similarTo}\n` : '';
  return [
    `📉 Падение ставки Fragment · @${opts.username}`,
    '━━━━━━━━━━',
    `Минимальная ставка снизилась на -${opts.dropPercent}%!`,
    `Было: ${opts.previousPriceTon} TON → Стало: ${opts.currentPriceTon} TON`,
    `${simLine}Ссылка: https://fragment.com/username/${opts.username}`,
    '━━━━━━━━━━',
    'Откройте Mini App (/app), чтобы посмотреть график истории цен.',
  ].join('\n');
}

export function getBotLocalizedCopy(lang: BotLang) {
  if (lang === 'en') {
    return {
      welcome:
        '✨ Gem Hunter — rare & high-value Telegram usernames (5–8 letters, no digits, clean from Fragment) + built-in AI assistant.\n━━━━━━━━━━\n🔎 /find — find a batch of available gem usernames\n🔍 /check word — inspect one handle (5–8 letters)\n🎯 /watch word — sniper & Fragment bid drop tracker\n🎭 /filters — length (5–8), masks (-lux, k*m*t) & alerts\n🤖 /ask question — ask free AI anything (no coding/harmful)\n📄 /export — download gems pack as .txt file\n🤝 /ref — invite a friend (+3 free days)\n📱 /app — open Liquid Glass Mini App\n💳 /buy — subscription (Stars ⭐ or @CryptoBot USDT/TON)\n❓ /help — all commands',
      paywall:
        'Access to pack search requires a subscription — from 25 ⭐ (~0.5 USDT) per week or 150 ⭐ (~3 USDT) per month. Pay with Telegram Stars or @CryptoBot, invite a friend (/ref), or enter a key: /activate KEY',
      help:
        'Bot Commands:\n🔎 /find — find rare available usernames (5–8 letters)\n🔍 /check word — check a single username\n🎯 /watch word — track taken/Fragment handle & bid drops\n👀 /watchlist — tracked handles & prices\n🎭 /filters [mask] — 5–8 letters, masks (-lux, k*m*t)\n🤖 /ask question — free AI assistant\n📄 /export — export free & saved handles (.txt)\n🤝 /ref — referral link (+3 days bonus)\n💎 /save word — save handle\n📱 /app — open Mini App (RU / EN)\n💳 /buy — subscription (Stars ⭐ & @CryptoBot USDT/TON)\n🔑 /activate <KEY> — activate key\n👤 /profile — subscription status',
      searching: 'Searching, up to 20 seconds…',
      notFound: 'not found in pack',
      trialGrantedHours: (h: number) =>
        `🎁 Welcome bonus: ${h}h unlimited trial unlocked!`,
      trialGrantedSearches: (n: number) =>
        `🎁 Welcome bonus: ${n} free trial search unlocked (/find)!`,
    };
  }
  return {
    welcome:
      '✨ Gem Hunter — поиск редких и дорогих юзернеймов (5–8 букв) без цифр и Fragment + встроенный ИИ-собеседник.\n━━━━━━━━━━\n🔎 /find — найти пачку красивых свободных юзов\n🔍 /check слово — проверить юз (5–8 букв)\n🎯 /watch слово — снайпер и трекер ставок Fragment\n🎭 /filters — длина (5–8 букв), маски (-lux, k*m*t) и пуши\n🤖 /ask вопрос — спросить ИИ о чём угодно\n📄 /export — скачать подборку .txt файлом\n🤝 /ref — пригласить друга (+3 дня бонусом)\n📱 /app — открыть Mini App (RU / EN)\n💳 /buy — подписка (Stars ⭐ или @CryptoBot USDT/TON)\n❓ /help — все команды',
    paywall:
      'Доступ к поиску по пачке платный — от 25 ⭐ (~0.5 USDT) за неделю или 150 ⭐ (~3 USDT) в месяц. Оплатите в Stars или крипте (@CryptoBot), пригласите друга (/ref) или введите ключ: /activate КЛЮЧ',
    help:
      'Команды бота:\n🔎 /find — найти дорогие свободные юзы (5–8 букв)\n🔍 /check слово — проверить один юз (5–8 букв)\n🎯 /watch слово — следить за занятым юзом и ценой на Fragment\n👀 /watchlist — список отслеживаемых юзов\n🎭 /filters [маска] — длина 5–8 букв, маски (-lux, k*m*t)\n🤖 /ask вопрос — бесплатный ИИ-ассистент\n📄 /export — выгрузить свободные и сохранённые юзы .txt\n🤝 /ref — реферальная ссылка (+3 дня за друга)\n💎 /save слово — сохранить юз\n📱 /app — открыть Mini App (RU / EN)\n💳 /buy — подписка (Stars ⭐ и @CryptoBot USDT/TON)\n🔑 /activate <ключ> — активировать доступ\n👤 /profile — статус подписки',
    searching: 'Ищу, это займёт до 20 секунд…',
    notFound: 'не найдено в пачке',
    trialGrantedHours: (h: number) =>
      `🎁 Бонус новичка: активирован бесплатный безлимит на ${h} ч.!`,
    trialGrantedSearches: (n: number) =>
      `🎁 Бонус новичка: начислено ${n} бесплатный пробный поиск (/find)!`,
  };
}
