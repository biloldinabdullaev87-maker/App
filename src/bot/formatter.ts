import { isPalindrome } from './finder/candidates.ts';
import type {
  BotInlineButton,
  PackEntry,
  TariffPlan,
  UsernamePattern,
} from './types.ts';

export function escapeTelegramHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Formats every bot message in bold + italic HTML (`<b><i>...</i></b>`)
 * while escaping unsafe HTML characters.
 */
export function toBoldItalicHtml(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '<b><i>...</i></b>';
  }
  return `<b><i>${escapeTelegramHtml(trimmed)}</i></b>`;
}

export function normalizeQuery(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function getRarityBadge(ton: number): string {
  if (ton >= 40) return '🔥 ТОП ГЕМ';
  if (ton >= 15) return '✨ РЕДКИЙ ГЕМ';
  return '💎 ГЕМ';
}

export function patternLabelRu(pattern: UsernamePattern): string {
  if (pattern === 'palindrome') return '🔄 Палиндром (aboba)';
  if (pattern === 'cvcvc') return '🎵 Чередование (cvcvc)';
  if (pattern === 'rare_free') return '🔤 Без редких (q/x/z/j/w)';
  if (pattern === 'doubles') return '👯 Двойные буквы (ballo)';
  return '🌐 Любая маска';
}

export function formatGemCardText(opts: {
  username: string;
  ton: number;
  isWord: boolean;
  status: 'free' | 'taken' | 'fragment' | 'locked';
  confirmed: boolean;
  note: string;
}): string {
  const badge = getRarityBadge(opts.ton);
  const kind = opts.isWord ? '📖 реальное слово' : '🧬 брендовый юз';
  const pal = isPalindrome(opts.username) ? ' · 🔄 палиндром' : '';
  const lines = [
    `${badge} · @${opts.username}`,
    `━━━━━━━━━━`,
    `💰 Оценка: ≈ ${opts.ton} TON`,
    `${kind}${pal}`,
  ];
  if (opts.status === 'free') {
    if (opts.isWord) {
      lines.push('🟡 На Fragment/t.me нет · проверь в ТГ (часть слов заморожена на старых банах)');
    } else {
      lines.push('🟢 Чистый бренд · на Fragment/t.me не найден');
    }
    if (!opts.confirmed) {
      lines.push(`🔍 Проверка в ТГ: t.me/${opts.username}`);
    }
  } else if (opts.status === 'locked') {
    lines.push(`⛔ ${opts.note || 'Ограничен Telegram (нельзя применить)'}`);
  } else if (opts.status === 'fragment') {
    lines.push(`🟣 ${opts.note || 'Выставлен на Fragment'}`);
  } else {
    lines.push(`🔴 ${opts.note || 'Занят в Telegram'}`);
  }
  return lines.join('\n');
}

export function formatFiltersText(opts: {
  minTon: number;
  wordsOnly: boolean;
  pattern: UsernamePattern;
  prefix: string;
  mask?: string;
  notifyOnFind: boolean;
  hasPersonalOverride: boolean;
}): string {
  return [
    '🎯 Персональные фильтры и умные маски',
    '━━━━━━━━━━',
    `💰 Порог оценки: от ${opts.minTon} TON`,
    `📖 Только слова: ${opts.wordsOnly ? 'Да' : 'Нет (слова + бренд)'}`,
    `🎭 Паттерн: ${patternLabelRu(opts.pattern)}`,
    `🔤 Начало (префикс): ${opts.prefix ? `@${opts.prefix}...` : 'любой'}`,
    `🧩 Точная маска: ${opts.mask ? `@${opts.mask}` : 'нет'}`,
    `🔔 Авто-уведомления: ${opts.notifyOnFind ? 'Вкл' : 'Выкл'}`,
    `📌 Режим: ${opts.hasPersonalOverride ? 'Личный фильтр' : 'По умолчанию (общий)'}`,
    '━━━━━━━━━━',
    'Маска/начало: /filters k*m*t, /filters -io или /filters be (сброс: /filters -)',
  ].join('\n');
}

export function formatReferralText(opts: {
  referralLink: string;
  referralCount: number;
  referralDaysEarned: number;
  bonusDays?: number;
}): string {
  const bonus = opts.bonusDays ?? 3;
  return [
    '🤝 Реферальная программа',
    '━━━━━━━━━━',
    `Приглашайте друзей и получайте +${bonus} бесплатных дня за каждого друга, который оплатит подписку!`,
    '',
    `🔗 Ваша личная ссылка:`,
    opts.referralLink,
    '━━━━━━━━━━',
    `👥 Приглашено с оплатой: ${opts.referralCount}`,
    `🎁 Начислено дней: +${opts.referralDaysEarned} дн.`,
  ].join('\n');
}

export function buildGemButtons(username: string): BotInlineButton[][] {
  return [
    [
      { text: '💎 Сохранить', callbackData: `save:${username}` },
      { text: '⏭ Пропустить', callbackData: `skip:${username}` },
    ],
    [
      { text: '🚫 Блок в ТГ (не ставится)', callbackData: `lock:${username}` },
      { text: '🔗 Открыть t.me', url: `https://t.me/${username}` },
    ],
  ];
}

export function buildWatchButton(username: string): BotInlineButton[][] {
  return [
    [
      { text: '🎯 Следить за юзом (Снайпер)', callbackData: `watch:${username}` },
      { text: '🔗 Открыть t.me', url: `https://t.me/${username}` },
    ],
  ];
}

export function formatPackResultsText(
  header: string,
  entries: PackEntry[],
): string {
  const lines = entries.slice(0, 20).map((entry, idx) => {
    const handle = entry.displayValue.startsWith('@')
      ? entry.displayValue
      : `@${entry.displayValue}`;
    const tonPart =
      typeof entry.estimateTon === 'number' && entry.estimateTon > 0
        ? `≈ ${entry.estimateTon} TON`
        : '';
    const metaParts = [entry.category, tonPart, entry.note].filter(Boolean);
    const meta = metaParts.length > 0 ? ` — ${metaParts.join(' · ')}` : '';
    return `${idx + 1}. ${handle}${meta}`;
  });
  const suffix =
    entries.length > 20
      ? `\n\nПоказано 20 из ${entries.length} совпадений.`
      : '';
  return `${header}\n\n${lines.join('\n')}${suffix}`;
}

export function formatTariffsText(tariffs: TariffPlan[]): string {
  const active = tariffs.filter((t) => t.active);
  if (active.length === 0) {
    return 'Тарифы временно недоступны. Обратитесь к администратору.';
  }
  const lines = active.map((t) => {
    const cryptoPart =
      typeof t.usdtPrice === 'number' && t.usdtPrice > 0
        ? ` · ${t.usdtPrice} USDT`
        : '';
    return `⭐ ${t.name} (${t.durationDays} дн.) — ${t.starsPrice} ⭐${cryptoPart}`;
  });
  return lines.join('\n');
}

export function formatDateRu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
