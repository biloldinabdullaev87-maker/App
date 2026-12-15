import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Download, RotateCcw, Send, Star } from 'lucide-react';
import {
  extractApiErrorMessage,
  isAbortError,
  runLiveSimulatorCheck,
  runLiveSimulatorFind,
  sendSimulatorInput,
} from '../api';
import { formatRichMessageHtml } from '../bot/formatter';
import type {
  BotInlineButton,
  BotStoreData,
  BotUser,
  TariffPlan,
} from '../bot/types';
import { AnimatedCounter } from './miniapp/iosMotion';
import { useToast } from './ui/ToastProvider';
import {
  MP_EASE,
  MagneticActionButton,
  SpotlightSurface,
} from './ui/motionPrimitives';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
  onNavigateTab: (tab: 'pack' | 'tariffs' | 'users' | 'settings') => void;
  onOpenMiniApp?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  html?: string;
  edited?: boolean;
  buttons?: BotInlineButton[][];
  invoiceTariff?: TariffPlan;
  documentFile?: { filename: string; content: string };
  timestamp: string;
}

function unescapeHtml(str: string): string {
  return str
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function renderInlineTelegramTokens(
  raw: string,
  keyPrefix: string,
  onCodeClick?: (val: string) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /<(b|i|code)>([\s\S]*?)<\/\1>/gi;
  let lastIndex = 0;
  let idx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(unescapeHtml(raw.slice(lastIndex, match.index)));
    }
    const tag = match[1].toLowerCase();
    const inner = match[2];
    const nodeKey = `${keyPrefix}_${idx++}`;

    if (tag === 'b') {
      nodes.push(
        <strong
          key={nodeKey}
          className="font-bold text-[#111113] dark:text-white"
        >
          {renderInlineTelegramTokens(inner, nodeKey, onCodeClick)}
        </strong>,
      );
    } else if (tag === 'i') {
      nodes.push(
        <em
          key={nodeKey}
          className="italic text-[#6E6E73] dark:text-white/75"
        >
          {renderInlineTelegramTokens(inner, nodeKey, onCodeClick)}
        </em>,
      );
    } else if (tag === 'code') {
      const codeText = unescapeHtml(inner);
      nodes.push(
        <button
          key={nodeKey}
          type="button"
          onClick={() => onCodeClick?.(codeText)}
          title="Нажмите чтобы скопировать или подставить"
          className="inline px-1.5 py-0.5 mx-0.5 rounded-[8px] bg-black/[0.06] dark:bg-white/[0.10] hover:bg-[#536DFF]/15 text-[#435BFF] dark:text-[#A9B8FF] font-mono text-[12px] font-semibold border border-black/[0.08] dark:border-white/[0.12] transition-colors cursor-pointer align-baseline"
        >
          {codeText}
        </button>,
      );
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < raw.length) {
    nodes.push(unescapeHtml(raw.slice(lastIndex)));
  }
  return nodes;
}

function renderTelegramHtml(
  html: string,
  onCodeClick?: (val: string) => void,
): ReactNode {
  const parts: ReactNode[] = [];
  const bqRe = /<blockquote>([\s\S]*?)<\/blockquote>/gi;
  let lastIndex = 0;
  let idx = 0;
  let match: RegExpExecArray | null;

  while ((match = bqRe.exec(html)) !== null) {
    const before = html.slice(lastIndex, match.index).replace(/^\n+|\n+$/g, '');
    if (before) {
      parts.push(
        <div key={`txt_${idx}`} className="whitespace-pre-wrap">
          {renderInlineTelegramTokens(before, `t_${idx}`, onCodeClick)}
        </div>,
      );
    }
    const inner = match[1].replace(/^\n+|\n+$/g, '');
    parts.push(
      <blockquote
        key={`bq_${idx}`}
        className="my-1.5 rounded-[14px] border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.04] dark:bg-white/[0.05] px-3.5 py-2.5 text-[13px] text-[#111113]/90 dark:text-white/85 whitespace-pre-wrap"
      >
        {renderInlineTelegramTokens(inner, `q_${idx}`, onCodeClick)}
      </blockquote>,
    );
    idx += 1;
    lastIndex = bqRe.lastIndex;
  }

  const tail = html.slice(lastIndex).replace(/^\n+|\n+$/g, '');
  if (tail) {
    parts.push(
      <div key={`tail_${idx}`} className="whitespace-pre-wrap">
        {renderInlineTelegramTokens(tail, `tail_${idx}`, onCodeClick)}
      </div>,
    );
  }
  return <div className="space-y-1">{parts}</div>;
}

function isUserActive(user: BotUser): boolean {
  if (user.role === 'admin') return true;
  if (!user.subscriptionExpiresAt) return false;
  return new Date(user.subscriptionExpiresAt).getTime() > Date.now();
}

export function OverviewAndSimulator({
  store,
  onStoreUpdate,
  onNavigateTab,
  onOpenMiniApp,
}: Props) {
  const { showToast } = useToast();
  const [selectedUserId, setSelectedUserId] = useState<string>(
    store.users[1]?.telegramId || store.users[0]?.telegramId || '100200302',
  );
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init_1',
      sender: 'bot',
      text: store.settings.texts.welcome,
      html: formatRichMessageHtml(store.settings.texts.welcome),
      buttons: [
        [
          { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
          { text: '💳 Купить доступ', callbackData: 'cmd:buy' },
        ],
        [
          { text: '👤 Профиль', callbackData: 'cmd:profile' },
          { text: '❓ Помощь', callbackData: 'cmd:help' },
        ],
      ],
      timestamp: 'Сейчас',
    },
  ]);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const intervalsRef = useRef<number[]>([]);
  const sendingRef = useRef(false);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      intervalsRef.current.forEach((i) => window.clearInterval(i));
    };
  }, []);

  useEffect(() => {
    const el = chatContainerRef.current;
    if (el && messages.length > 1) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const activePersona =
    store.users.find((u) => u.telegramId === selectedUserId) || store.users[0];

  const activeSubscribersCount = store.users.filter(isUserActive).length;
  const totalStars = store.users.reduce((acc, u) => acc + u.starsSpent, 0);

  const nowTime = () =>
    new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleDispatch = async (opts: {
    text?: string;
    callbackData?: string;
    simulatePaymentTariffId?: string;
    userBubbleLabel?: string;
    sourceMessageId?: string;
  }) => {
    if (!activePersona || sendingRef.current) return;
    sendingRef.current = true;
    const label = opts.userBubbleLabel ?? opts.text;
    if (label && !opts.sourceMessageId) {
      setMessages((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}_${Math.random()}`,
          sender: 'user',
          text: label,
          timestamp: nowTime(),
        },
      ]);
    }

    setIsSending(true);
    try {
      const res = await sendSimulatorInput({
        telegramId: activePersona.telegramId,
        username: activePersona.username,
        firstName: activePersona.firstName,
        text: opts.text,
        callbackData: opts.callbackData,
        simulatePaymentTariffId: opts.simulatePaymentTariffId,
      });
      onStoreUpdate(res.store);

      for (const action of res.actions) {
        if (action.type === 'send_message') {
          setMessages((prev) => [
            ...prev,
            {
              id: `b_${Date.now()}_${Math.random()}`,
              sender: 'bot',
              text: action.text,
              html: action.html,
              buttons: action.buttons,
              timestamp: nowTime(),
            },
          ]);
        } else if (action.type === 'edit_message') {
          if (opts.sourceMessageId) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === opts.sourceMessageId
                  ? {
                      ...m,
                      text: action.text,
                      html: action.html,
                      buttons: action.buttons,
                      edited: true,
                      timestamp: nowTime(),
                    }
                  : m,
              ),
            );
          } else {
            setMessages((prev) => [
              ...prev,
              {
                id: `b_${Date.now()}_${Math.random()}`,
                sender: 'bot',
                text: action.text,
                html: action.html,
                buttons: action.buttons,
                timestamp: nowTime(),
              },
            ]);
          }
        } else if (action.type === 'notify_user') {
          setMessages((prev) => [
            ...prev,
            {
              id: `notify_${Date.now()}_${Math.random()}`,
              sender: 'bot',
              text: `[Уведомление пользователю ${action.telegramId}]\n${action.text}`,
              html: action.html,
              buttons: action.buttons,
              timestamp: nowTime(),
            },
          ]);
        } else if (action.type === 'send_invoice') {
          setMessages((prev) => [
            ...prev,
            {
              id: `inv_${Date.now()}_${Math.random()}`,
              sender: 'bot',
              text: `Счёт Telegram Stars: ${action.title} — ${action.amountStars} ⭐\n${action.description}`,
              html: formatRichMessageHtml(
                `Счёт Telegram Stars: ${action.title}\n━━━━━━━━━━\nК оплате: ${action.amountStars} ⭐\n${action.description}`,
              ),
              invoiceTariff: action.tariff,
              timestamp: nowTime(),
            },
          ]);
        } else if (action.type === 'send_document') {
          setMessages((prev) => [
            ...prev,
            {
              id: `doc_${Date.now()}_${Math.random()}`,
              sender: 'bot',
              text: `${action.caption}\n📎 Файл: ${action.filename}`,
              html: formatRichMessageHtml(`${action.caption}\n📎 Файл: ${action.filename}`),
              documentFile: {
                filename: action.filename,
                content: action.content,
              },
              buttons: action.buttons,
              timestamp: nowTime(),
            },
          ]);
        } else if (action.type === 'run_live_check') {
          const tempId = `chk_${Date.now()}_${Math.random()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: tempId,
              sender: 'bot',
              text: action.checkingText,
              html: action.checkingHtml,
              timestamp: nowTime(),
            },
          ]);
          const live = await runLiveSimulatorCheck(action.username);
          onStoreUpdate(live.store);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempId
                ? {
                    ...m,
                    text: live.text,
                    html: live.html,
                    buttons: live.buttons,
                    edited: true,
                    timestamp: nowTime(),
                  }
                : m,
            ),
          );
        } else if (action.type === 'run_live_find') {
          const tempId = `live_${Date.now()}_${Math.random()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: tempId,
              sender: 'bot',
              text: action.searchingText,
              html: action.searchingHtml,
              timestamp: nowTime(),
            },
          ]);

          let frame = 0;
          const frames = ['🔎', '🔍'];
          const animInterval = window.setInterval(() => {
            frame += 1;
            const filled = Math.min(6, frame + 1);
            const bar = '▰'.repeat(filled) + '▱'.repeat(6 - filled);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempId
                  ? {
                      ...m,
                      text: `${action.searchingText}\n${frames[frame % 2]} ${bar}  идёт проверка…`,
                      html: undefined,
                    }
                  : m,
              ),
            );
          }, 900);
          intervalsRef.current.push(animInterval);

          try {
            const liveRes = await runLiveSimulatorFind({
              minTon: action.minTon,
              wordsOnly: action.wordsOnly,
              pattern: action.pattern,
              lengthMode: action.lengthMode,
              prefix: action.prefix,
              mask: action.mask,
            });
            window.clearInterval(animInterval);
            onStoreUpdate(liveRes.store);

            if (liveRes.warning) {
              setMessages((prev) => [
                ...prev,
                {
                  id: `warn_${Date.now()}`,
                  sender: 'bot',
                  text: liveRes.warning || '',
                  html: formatRichMessageHtml(liveRes.warning || ''),
                  timestamp: nowTime(),
                },
              ]);
            }

            if (liveRes.cards.length > 0) {
              setMessages((prev) => [
                ...prev.filter((m) => m.id !== tempId),
                ...liveRes.cards.map((c, idx) => ({
                  id: `card_${Date.now()}_${idx}`,
                  sender: 'bot' as const,
                  text: c.text,
                  html: c.html,
                  buttons: c.buttons,
                  timestamp: nowTime(),
                })),
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempId
                    ? {
                        ...m,
                        text: action.missText,
                        buttons: action.missButtons,
                        edited: true,
                        timestamp: nowTime(),
                      }
                    : m,
                ),
              );
            }
          } catch (liveErr) {
            window.clearInterval(animInterval);
            const errMsg = extractApiErrorMessage(
              liveErr,
              'Не удалось завершить живой поиск. Попробуйте снова.',
            );
            if (!isAbortError(liveErr)) {
              showToast(errMsg, { kind: 'error' });
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempId
                  ? {
                      ...m,
                      text: `${action.missText}\n\n⚠️ ${errMsg}`,
                      buttons: action.missButtons,
                      edited: true,
                      timestamp: nowTime(),
                    }
                  : m,
              ),
            );
          }
        } else if (action.type === 'send_searching_then_resolve') {
          const tempId = `search_${Date.now()}_${Math.random()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: tempId,
              sender: 'bot',
              text: action.searchingText,
              timestamp: nowTime(),
            },
          ]);

          const delay = Math.min(Math.max(action.delayMs, 300), 3000);
          await new Promise<void>((resolve) => {
            const timerId = window.setTimeout(() => {
              if (action.found) {
                const cardMsgs: ChatMessage[] =
                  action.cards && action.cards.length > 0
                    ? action.cards.map((c, idx) => ({
                        id: `card_${Date.now()}_${idx}`,
                        sender: 'bot',
                        text: c.text,
                        html: c.html,
                        buttons: c.buttons,
                        timestamp: nowTime(),
                      }))
                    : [
                        {
                          id: `res_${Date.now()}_${Math.random()}`,
                          sender: 'bot',
                          text: action.resultText,
                          html: action.resultHtml,
                          timestamp: nowTime(),
                        },
                      ];
                setMessages((prev) => [
                  ...prev.filter((m) => m.id !== tempId),
                  ...cardMsgs,
                ]);
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempId
                      ? {
                          ...m,
                          text: action.missText,
                          html: action.missHtml,
                          buttons: action.missButtons,
                          edited: true,
                          timestamp: nowTime(),
                        }
                      : m,
                  ),
                );
              }
              resolve();
            }, delay);
            timersRef.current.push(timerId);
          });
        }
      }
    } catch (err) {
      const errMsg = extractApiErrorMessage(err, 'Ошибка обработки команды в симуляторе');
      if (!isAbortError(err)) {
        showToast(errMsg, { kind: 'error' });
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'bot',
          text: errMsg,
          timestamp: nowTime(),
        },
      ]);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = inputText.trim();
    if (!val) return;
    setInputText('');
    void handleDispatch({ text: val });
  };

  const resetChat = () => {
    setMessages([
      {
        id: `reset_${Date.now()}`,
        sender: 'bot',
        text: store.settings.texts.welcome,
        html: formatRichMessageHtml(store.settings.texts.welcome),
        buttons: [
          [
            { text: '🔎 Найти юзы', callbackData: 'cmd:find' },
            { text: '💳 Купить доступ', callbackData: 'cmd:buy' },
          ],
          [
            { text: '👤 Профиль', callbackData: 'cmd:profile' },
            { text: '❓ Помощь', callbackData: 'cmd:help' },
          ],
        ],
        timestamp: nowTime(),
      },
    ]);
  };

  const accessBadgeText = (logAccess: string) => {
    if (logAccess === 'paid') return 'По подписке';
    if (logAccess === 'admin') return 'Админ';
    if (logAccess === 'free_trial') return 'Пробный';
    return 'Отказ (нужна оплата)';
  };

  return (
    <div className="space-y-4">
      {/* 4-column Bento KPI strip with Motion-Primitives SpotlightSurface */}
      <section
        aria-label="Ключевые показатели бота"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <SpotlightSurface className="mp-panel-card p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-white/60 truncate">
            Проверено / В пачке
          </div>
          <div className="mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="ios-title text-xl sm:text-2xl font-bold text-[#111113] dark:text-white tabular-nums">
              <AnimatedCounter value={store.checks.length} /> ·{' '}
              <AnimatedCounter value={store.pack.length} />
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('pack')}
              className="self-start text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap shrink-0"
            >
              Открыть базу
            </button>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-white/60 truncate">
            Активных подписок
          </div>
          <div className="mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="ios-title text-xl sm:text-2xl font-bold text-[#111113] dark:text-white tabular-nums">
              <AnimatedCounter value={activeSubscribersCount} /> /{' '}
              <AnimatedCounter value={store.users.length} />
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="self-start text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap shrink-0"
            >
              Пользователи
            </button>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-white/60 truncate">
            Порог и фильтр
          </div>
          <div className="mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="ios-title text-xl sm:text-2xl font-bold text-[#111113] dark:text-white tabular-nums">
              <AnimatedCounter value={store.settings.minTon} suffix=" TON" />
            </span>
            <span className="text-[11px] sm:text-xs text-[#6E6E73] dark:text-white/55 whitespace-nowrap">
              {store.settings.wordsOnly ? 'Только слова' : 'Слова + бренд'}
            </span>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="mp-panel-card p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-white/60 truncate">
            Выручка Stars
          </div>
          <div className="mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="ios-title text-xl sm:text-2xl font-bold text-[#111113] dark:text-white tabular-nums">
              <AnimatedCounter value={totalStars} suffix=" ⭐" />
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('tariffs')}
              className="self-start text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap shrink-0"
            >
              Тарифы
            </button>
          </div>
        </SpotlightSurface>
      </section>

      {/* Main 2-column split: Simulator + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Live Telegram Chat Simulator */}
        <section
          aria-label="Симулятор Telegram-бота"
          className="lg:col-span-7 mp-panel-card flex flex-col overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-black/[0.07] dark:border-white/[0.09] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="ios-title text-sm sm:text-base font-bold text-[#111113] dark:text-white">
                Живой тест бота в Telegram
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5 line-clamp-2">
                Карточное HTML-оформление (цитаты, копируемые чипы, жирные заголовки) ·
                ИИ-автоответчик чата
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="sim-persona" className="sr-only">
                Выберите тестового пользователя
              </label>
              <select
                id="sim-persona"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="mp-panel-input flex-1 sm:flex-initial min-w-0 min-h-[44px] text-xs font-semibold px-3 py-2"
              >
                {store.users.map((u) => {
                  const active = isUserActive(u);
                  return (
                    <option key={u.telegramId} value={u.telegramId}>
                      @{u.username} (
                      {u.role === 'admin'
                        ? 'Админ'
                        : active
                          ? 'Оплачен'
                          : 'Без оплаты'}
                      )
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={resetChat}
                aria-label="Очистить чат симулятора"
                className="ios-btn mp-btn-secondary w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick command bar */}
          <div className="px-4 sm:px-5 py-2.5 bg-black/[0.02] dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
            <span className="text-xs text-[#6E6E73] dark:text-white/50 whitespace-nowrap shrink-0 mr-1">
              Команды:
            </span>
            {[
              { label: '/find (5–8 букв)', cmd: '/find' },
              { label: '/filters', cmd: '/filters' },
              { label: '/ask Что такое CVCVC?', cmd: '/ask Что такое CVCVC?' },
              { label: 'Тест блока: код Python', cmd: 'Напиши код на Python' },
              { label: '/watch music', cmd: '/watch music' },
              { label: '/export', cmd: '/export' },
              { label: '/ref', cmd: '/ref' },
              { label: '/check aurora', cmd: '/check aurora' },
              { label: '/buy', cmd: '/buy' },
              ...(activePersona?.role === 'admin'
                ? [{ label: '/admin', cmd: '/admin' }]
                : []),
            ].map((item) => (
              <button
                key={item.cmd}
                type="button"
                disabled={isSending}
                onClick={() => void handleDispatch({ text: item.cmd })}
                className="ios-btn mp-btn-secondary px-3 py-1.5 min-h-[36px] text-[11px] font-mono rounded-[10px] whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Chat viewport */}
          <div
            ref={chatContainerRef}
            data-testid="simulator-messages"
            className="flex-1 min-h-[320px] max-h-[420px] overflow-y-auto p-4 space-y-3 bg-black/[0.025] dark:bg-black/25"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: MP_EASE }}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-[20px] px-4 py-2.5 text-sm leading-relaxed border ${
                      isUser
                        ? 'bg-[#111113]/[0.88] dark:bg-white/[0.16] text-white border-black/[0.16] dark:border-white/[0.24] shadow-[0_8px_20px_rgba(0,0,0,0.18)]'
                        : 'bg-white/95 dark:bg-white/[0.08] text-[#111113] dark:text-[#F5F5F7] border-black/[0.07] dark:border-white/[0.11] shadow-[0_8px_24px_rgba(0,0,0,0.08)]'
                    }`}
                  >
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    ) : msg.html ? (
                      renderTelegramHtml(msg.html, (codeVal) => {
                        if (codeVal.startsWith('/')) {
                          setInputText(codeVal);
                        } else {
                          void navigator.clipboard
                            ?.writeText(codeVal)
                            .then(() => showToast(`Скопировано: ${codeVal}`, { kind: 'success' }))
                            .catch(() => showToast('Не удалось скопировать', { kind: 'error' }));
                        }
                      })
                    ) : (
                      <div className="whitespace-pre-wrap font-semibold text-[#111113] dark:text-white/90">
                        {msg.text}
                      </div>
                    )}

                    {msg.documentFile && (
                      <div className="mt-2.5 pt-2 border-t border-black/[0.07] dark:border-white/[0.09]">
                        <button
                          type="button"
                          onClick={() => {
                            if (!msg.documentFile) return;
                            const blob = new Blob([msg.documentFile.content], {
                              type: 'text/plain;charset=utf-8',
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = msg.documentFile.filename;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="ios-btn mp-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[12px]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Скачать {msg.documentFile.filename}
                        </button>
                      </div>
                    )}

                    {msg.invoiceTariff && (
                      <div className="mt-3 pt-2.5 border-t border-black/[0.07] dark:border-white/[0.09]">
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() =>
                            void handleDispatch({
                              simulatePaymentTariffId: msg.invoiceTariff?.id,
                              userBubbleLabel: `Оплата ${msg.invoiceTariff?.starsPrice} ⭐ (${msg.invoiceTariff?.name})`,
                            })
                          }
                          className="ios-btn mp-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[12px] whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5 text-[#F5D98C] fill-[#F5D98C]" />
                          Оплатить {msg.invoiceTariff.starsPrice} ⭐ (тест)
                        </button>
                      </div>
                    )}

                    {msg.buttons && msg.buttons.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        {msg.buttons.map((row, rIdx) => (
                          <div key={rIdx} className="flex flex-wrap gap-1.5">
                            {row.map((btn, bIdx) =>
                              btn.webAppUrl ? (
                                <button
                                  key={`${bIdx}_webapp`}
                                  type="button"
                                  onClick={() => onOpenMiniApp?.()}
                                  className="ios-btn mp-btn-primary px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-[12px] whitespace-nowrap"
                                >
                                  {btn.text}
                                </button>
                              ) : btn.url ? (
                                <a
                                  key={`${bIdx}_${btn.url}`}
                                  href={btn.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ios-btn mp-btn-secondary inline-flex items-center px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-[12px] whitespace-nowrap"
                                >
                                  {btn.text}
                                </a>
                              ) : (
                                <button
                                  key={btn.callbackData || bIdx}
                                  type="button"
                                  disabled={isSending}
                                  onClick={() =>
                                    void handleDispatch({
                                      callbackData: btn.callbackData,
                                      userBubbleLabel: btn.text,
                                      sourceMessageId:
                                        btn.callbackData?.startsWith('save:') ||
                                        btn.callbackData?.startsWith('skip:') ||
                                        btn.callbackData?.startsWith('lock:') ||
                                        btn.callbackData?.startsWith('set:') ||
                                        btn.callbackData?.startsWith('flt:') ||
                                        btn.callbackData?.startsWith('adm:') ||
                                        btn.callbackData === 'cmd:admin'
                                          ? msg.id
                                          : undefined,
                                    })
                                  }
                                  className="ios-btn mp-btn-secondary px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-[12px] whitespace-nowrap"
                                >
                                  {btn.text}
                                </button>
                              ),
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div
                      className={`mt-1.5 flex items-center justify-end gap-2 text-[11px] tabular-nums ${
                        isUser
                          ? 'text-white/70'
                          : 'text-[#6E6E73] dark:text-white/45'
                      }`}
                    >
                      {msg.edited && <span>изменено</span>}
                      <span>{msg.timestamp}</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
            <div />
          </div>

          {/* Input bar */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-white/60 dark:bg-white/[0.03] border-t border-black/[0.07] dark:border-white/[0.09] flex items-center gap-2"
          >
            <label htmlFor="sim-input" className="sr-only">
              Команда для бота
            </label>
            <input
              id="sim-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Напишите вопрос ИИ или /find, /check aurora, /filters…"
              className="mp-panel-input flex-1 min-w-0 min-h-[44px] text-base sm:text-sm px-3.5 py-2"
            />
            <MagneticActionButton
              type="submit"
              disabled={isSending || !inputText.trim()}
              ariaLabel="Отправить команду"
              className="mp-btn-primary inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-sm font-semibold rounded-[14px] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Отправить</span>
            </MagneticActionButton>
          </form>
        </section>

        {/* Right: Recent Search Logs */}
        <section
          aria-label="Последние запросы поиска"
          className="lg:col-span-5 mp-panel-card flex flex-col overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-black/[0.07] dark:border-white/[0.09] flex items-center justify-between gap-3">
            <div>
              <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
                Журнал команды /find
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
                История проверок и срабатываний платного доступа
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#6E6E73] dark:text-white/60 tabular-nums whitespace-nowrap shrink-0">
              {store.logs.length} зап.
            </span>
          </div>

          <div className="flex-1 divide-y divide-black/[0.06] dark:divide-white/[0.07] overflow-y-auto max-h-[460px] no-scrollbar">
            {store.logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6E6E73] dark:text-white/55">
                Пока нет запросов. Отправьте /find в симуляторе слева.
              </div>
            ) : (
              store.logs.slice(0, 25).map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-[#111113] dark:text-white">
                      <span className="font-mono truncate">{log.query}</span>
                      <span
                        aria-hidden="true"
                        className="text-black/25 dark:text-white/25"
                      >
                        ·
                      </span>
                      <span className="text-xs font-normal text-[#6E6E73] dark:text-white/55 truncate">
                        @{log.username}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#6E6E73] dark:text-white/55 flex items-center gap-2">
                      <span
                        className={
                          log.accessType === 'denied'
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }
                      >
                        {accessBadgeText(log.accessType)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(log.timestamp).toLocaleTimeString('ru-RU', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-xs font-mono font-semibold text-[#111113]/80 dark:text-white/80 tabular-nums">
                      {log.accessType === 'denied'
                        ? 'Блок'
                        : log.foundCount > 0
                          ? `Найдено: ${log.foundCount}`
                          : 'Проверка'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
