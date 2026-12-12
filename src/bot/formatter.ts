import { isPalindrome } from './finder/candidates.ts';
import type {
  BotInlineButton,
  PackEntry,
  TariffPlan,
  UsernameLengthMode,
  UsernamePattern,
} from './types.ts';

export function escapeTelegramHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Legacy bold-italic helper kept for short status lines and compatibility.
 */
export function toBoldItalicHtml(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '<b><i>...</i></b>';
  }
  return `<b><i>${escapeTelegramHtml(trimmed)}</i></b>`;
}

function decorateInlineEntities(escapedLine: string): string {
  // Highlight Telegram handles, slash commands, PACK-* keys, and wildcard masks with <code>
  return escapedLine
    .replace(/(^|\s)(@[a-zA-Z0-9_*]{3,32})/g, '$1<code>$2</code>')
    .replace(
      /(^|\s)(\/[a-zA-Z0-9_]+(?:\s+КЛЮЧ)?)/g,
      '$1<code>$2</code>',
    )
    .replace(/\b(PACK-[A-Z0-9-]+)\b/g, '<code>$1</code>')
    .replace(
      /(^|\s)((?=[a-z*?]*[a-z])(?=[a-z*?]*[*?])[a-z*?]{3,10})(?=$|\s|[,.)!?:;])/g,
      '$1<code>$2</code>',
    );
}

/**
 * Formats ordinary bot messages into a clean editorial Telegram HTML layout:
 * - Bold header line (<b>...</b>)
 * - Sleek vertical-bar card (<blockquote>...</blockquote>) for separated structured blocks
 * - Tappable copyable <code> chips for @usernames, /commands, masks, and keys
 * - Italicized footer notes/tips
 */
export function formatRichMessageHtml(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return '<i>...</i>';
  }

  const lines = trimmed.split('\n');
  const separatorPattern = /^[━─—=]{4,}$/;

  // Single short line -> clean bold-highlight
  if (lines.length === 1) {
    return decorateInlineEntities(escapeTelegramHtml(lines[0]));
  }

  // Split into sections by ━━━━━━━━━━ separator lines
  const sections: string[][] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (separatorPattern.test(line.trim())) {
      sections.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  sections.push(current);

  // If no separator line exists, format first line bold + body cleanly
  if (sections.length === 1) {
    const [first, ...rest] = sections[0];
    const header = `<b>${decorateInlineEntities(escapeTelegramHtml(first))}</b>`;
    const body = rest
      .map((l) => decorateInlineEntities(escapeTelegramHtml(l)))
      .join('\n');
    return body ? `${header}\n${body}` : header;
  }

  const out: string[] = [];
  sections.forEach((sec, idx) => {
    const cleanSec = sec.filter((l, i) => !(i === 0 && !l.trim()) && !(i === sec.length - 1 && !l.trim()));
    if (cleanSec.length === 0) return;

    if (idx === 0) {
      // Top section: bold header + optional subtitle lines
      const [head, ...sub] = cleanSec;
      out.push(`<b>${decorateInlineEntities(escapeTelegramHtml(head))}</b>`);
      if (sub.length > 0) {
        out.push(
          sub
            .map((l) => `<i>${decorateInlineEntities(escapeTelegramHtml(l))}</i>`)
            .join('\n'),
        );
      }
    } else if (idx === 1) {
      // Main data block inside Telegram's sleek <blockquote> card
      const inner = cleanSec
        .map((l) => decorateInlineEntities(escapeTelegramHtml(l)))
        .join('\n');
      out.push(`<blockquote>${inner}</blockquote>`);
    } else {
      // Footer hint / CTA lines
      const inner = cleanSec
        .map((l) =>
          l.trim().startsWith('http')
            ? escapeTelegramHtml(l)
            : decorateInlineEntities(escapeTelegramHtml(l)),
        )
        .join('\n');
      out.push(inner);
    }
  });

  return out.join('\n');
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

export function lengthLabelRu(lengthMode: UsernameLengthMode = 'any'): string {
  if (lengthMode === '5') return '5 букв';
  if (lengthMode === '6') return '6 букв';
  if (lengthMode === '7_8') return '7–8 букв';
  return '5–8 букв (любая)';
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
  const lenTag = `${opts.username.length} букв`;
  const lines = [
    `${badge} · @${opts.username}`,
    `━━━━━━━━━━`,
    `💰 Оценка: ≈ ${opts.ton} TON · 🔤 ${lenTag}`,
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
  lengthMode?: UsernameLengthMode;
  prefix: string;
  mask?: string;
  notifyOnFind: boolean;
  hasPersonalOverride: boolean;
}): string {
  return [
    '🎯 Персональные фильтры и умные маски',
    '━━━━━━━━━━',
    `💰 Порог оценки: от ${opts.minTon} TON`,
    `📏 Длина юза: ${lengthLabelRu(opts.lengthMode)}`,
    `📖 Только слова: ${opts.wordsOnly ? 'Да' : 'Нет (слова + бренд)'}`,
    `🎭 Паттерн: ${patternLabelRu(opts.pattern)}`,
    `🔤 Начало (префикс): ${opts.prefix ? `@${opts.prefix}...` : 'любой'}`,
    `🧩 Точная маска: ${opts.mask ? `@${opts.mask}` : 'нет'}`,
    `🔔 Авто-уведомления: ${opts.notifyOnFind ? 'Вкл' : 'Выкл'}`,
    `📌 Режим: ${opts.hasPersonalOverride ? 'Личный фильтр' : 'По умолчанию (общий)'}`,
    '━━━━━━━━━━',
    'Маска/начало: /filters k*m*t, /filters -io, /filters -lux или /filters be (сброс: /filters -)',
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
  return `${header}\n━━━━━━━━━━\n${lines.join('\n')}${suffix}`;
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
