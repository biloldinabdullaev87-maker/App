import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Send, RotateCcw, Star } from 'lucide-react';
import {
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
        <strong key={nodeKey} className="font-bold text-slate-900">
          {renderInlineTelegramTokens(inner, nodeKey, onCodeClick)}
        </strong>,
      );
    } else if (tag === 'i') {
      nodes.push(
        <em key={nodeKey} className="italic text-slate-600">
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
          className="inline px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 font-mono text-[12px] font-semibold border border-slate-200/80 transition-colors cursor-pointer align-baseline"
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
        className="my-1.5 border-l-2 border-blue-500 bg-slate-50/90 rounded-r-lg px-3 py-2 text-[13px] text-slate-800 whitespace-pre-wrap"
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

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    const el = chatContainerRef.current;
    if (el) {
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
    if (!activePersona || isSending) return;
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
          } catch {
            window.clearInterval(animInterval);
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
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'bot',
          text:
            err instanceof Error
              ? err.message
              : 'Ошибка обработки команды в симуляторе',
          timestamp: nowTime(),
        },
      ]);
    } finally {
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
      {/* 4-column KPI strip (2x2 crisp grid on phone, 4x1 on desktop) */}
      <section
        aria-label="Ключевые показатели бота"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="bg-white p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
            Проверено / В пачке
          </div>
          <div className="mt-1.5 sm:mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
              {store.checks.length} · {store.pack.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('pack')}
              className="self-start text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Открыть базу
            </button>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
            Активных подписок
          </div>
          <div className="mt-1.5 sm:mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
              {activeSubscribersCount} / {store.users.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="self-start text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Пользователи
            </button>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
            Порог и фильтр
          </div>
          <div className="mt-1.5 sm:mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
              {store.settings.minTon} TON
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">
              {store.settings.wordsOnly ? 'Только слова' : 'Слова + бренд'}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
            Выручка Stars
          </div>
          <div className="mt-1.5 sm:mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <span className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
              {totalStars} ⭐
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('tariffs')}
              className="self-start text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Тарифы
            </button>
          </div>
        </div>
      </section>

      {/* Main 2-column split: Simulator + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Live Telegram Chat Simulator */}
        <section
          aria-label="Симулятор Telegram-бота"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Живой тест бота в Telegram
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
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
                className="flex-1 sm:flex-initial min-w-0 min-h-[40px] text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick command bar (horizontal swipe on phone, wrap on desktop) */}
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
            <span className="text-xs text-slate-500 whitespace-nowrap shrink-0 mr-1">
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
                className="px-2.5 py-1 min-h-[30px] text-[11px] font-mono bg-white border border-slate-200 rounded-md text-slate-700 hover:border-blue-400 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Chat viewport */}
          <div
            ref={chatContainerRef}
            data-testid="simulator-messages"
            className="flex-1 min-h-[320px] max-h-[410px] overflow-y-auto p-4 space-y-3 bg-slate-100/70"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed border shadow-xs ${
                      isUser
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-900 border-slate-200'
                    }`}
                  >
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    ) : msg.html ? (
                      renderTelegramHtml(msg.html, (codeVal) => {
                        if (codeVal.startsWith('/')) {
                          setInputText(codeVal);
                        } else {
                          void navigator.clipboard?.writeText(codeVal);
                        }
                      })
                    ) : (
                      <div className="whitespace-pre-wrap font-semibold text-slate-800">
                        {msg.text}
                      </div>
                    )}

                    {msg.documentFile && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Скачать {msg.documentFile.filename}
                        </button>
                      </div>
                    )}

                    {msg.invoiceTariff && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() =>
                            void handleDispatch({
                              simulatePaymentTariffId: msg.invoiceTariff?.id,
                              userBubbleLabel: `Оплата ${msg.invoiceTariff?.starsPrice} ⭐ (${msg.invoiceTariff?.name})`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5" />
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
                                  className="px-3 py-1.5 text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg border border-blue-200 transition-colors whitespace-nowrap"
                                >
                                  {btn.text}
                                </button>
                              ) : btn.url ? (
                                <a
                                  key={`${bIdx}_${btn.url}`}
                                  href={btn.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200 transition-colors whitespace-nowrap"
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
                                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200 transition-colors whitespace-nowrap"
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
                        isUser ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {msg.edited && <span>изменено</span>}
                      <span>{msg.timestamp}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            <div />
          </div>

          {/* Input bar */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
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
              className="flex-1 min-w-0 min-h-[42px] text-base sm:text-sm px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
            <button
              type="submit"
              disabled={isSending || !inputText.trim()}
              aria-label="Отправить команду"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 min-h-[42px] text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Отправить</span>
            </button>
          </form>
        </section>

        {/* Right: Recent Search Logs */}
        <section
          aria-label="Последние запросы поиска"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Журнал команды /find
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                История проверок и срабатываний платного доступа
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              {store.logs.length} записей
            </span>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[440px]">
            {store.logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Пока нет запросов. Отправьте /find в симуляторе слева.
              </div>
            ) : (
              store.logs.slice(0, 25).map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      <span className="font-mono truncate">{log.query}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-xs font-normal text-slate-500 truncate">
                        @{log.username}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-2">
                      <span
                        className={
                          log.accessType === 'denied'
                            ? 'text-red-600 font-medium'
                            : 'text-emerald-700 font-medium'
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
                    <span className="text-xs font-mono font-medium text-slate-700 tabular-nums">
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
