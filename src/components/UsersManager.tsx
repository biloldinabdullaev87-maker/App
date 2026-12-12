import { useState } from 'react';
import { Gift, Megaphone, Search, Send } from 'lucide-react';
import {
  grantFreeUserAccess,
  grantUserAccess,
  revokeUserAccess,
  sendBroadcast,
  updateUserRole,
} from '../api';
import type { BotStoreData, BotUser, BroadcastAudience } from '../bot/types';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
}

function getStatusInfo(user: BotUser): {
  label: string;
  tone: 'green' | 'amber' | 'red' | 'muted';
} {
  if (user.blocked) {
    return { label: 'Заблокирован', tone: 'red' };
  }
  if (user.role === 'admin') {
    return { label: 'Администратор', tone: 'green' };
  }
  if (!user.subscriptionExpiresAt) {
    return { label: 'Нет подписки', tone: 'muted' };
  }
  const diff = new Date(user.subscriptionExpiresAt).getTime() - Date.now();
  if (diff <= 0) {
    return { label: 'Истекла', tone: 'red' };
  }
  const days = Math.ceil(diff / 86_400_000);
  if (days <= 2) {
    return { label: `Активна · ${days} дн.`, tone: 'amber' };
  }
  return { label: `Активна · ${days} дн.`, tone: 'green' };
}

export function UsersManager({ store, onStoreUpdate }: Props) {
  const [filterText, setFilterText] = useState('');
  const [grantTarget, setGrantTarget] = useState('');
  const [grantDays, setGrantDays] = useState('7');
  const [grantPlanName, setGrantPlanName] = useState('');
  const [grantError, setGrantError] = useState<string | null>(null);
  const [grantSuccess, setGrantSuccess] = useState<string | null>(null);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastAudience, setBroadcastAudience] = useState<BroadcastAudience>('all');
  const [includeFindBtn, setIncludeFindBtn] = useState(true);
  const [includeBuyBtn, setIncludeBuyBtn] = useState(false);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(null);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBroadcastError(null);
    setBroadcastFeedback(null);
    if (!broadcastMsg.trim()) {
      setBroadcastError('Введите текст рассылки.');
      return;
    }
    setBroadcastSending(true);
    try {
      const res = await sendBroadcast({
        message: broadcastMsg.trim(),
        audience: broadcastAudience,
        includeFindButton: includeFindBtn,
        includeBuyButton: includeBuyBtn,
      });
      setBroadcastFeedback(
        `Готово! Охват: ${res.targetCount} · доставлено в Telegram: ${res.sentCount}${res.skippedDemoCount > 0 ? ` (демо-профилей: ${res.skippedDemoCount})` : ''}.`,
      );
      setBroadcastMsg('');
    } catch (err) {
      setBroadcastError(
        err instanceof Error ? err.message : 'Не удалось выполнить рассылку',
      );
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleGrantFree = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrantError(null);
    setGrantSuccess(null);
    if (!grantTarget.trim()) {
      setGrantError('Укажите @username или числовой Telegram ID.');
      return;
    }
    try {
      const days = Math.max(1, Number(grantDays) || 7);
      const res = await grantFreeUserAccess(
        grantTarget.trim(),
        days,
        grantPlanName.trim() || undefined,
      );
      onStoreUpdate(res.store);
      setGrantSuccess(
        `Подписка на ${days >= 3650 ? 'бессрочный период' : `${days} дн.`} выдана (${grantTarget.trim()}).`,
      );
      setGrantTarget('');
      setGrantPlanName('');
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : 'Не удалось выдать подписку',
      );
    }
  };

  const filtered = store.users.filter((u) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.firstName.toLowerCase().includes(q) ||
      u.telegramId.includes(q)
    );
  });

  const toneClass = (tone: 'green' | 'amber' | 'red' | 'muted') => {
    if (tone === 'green') return 'text-emerald-700 font-medium';
    if (tone === 'amber') return 'text-amber-700 font-medium';
    if (tone === 'red') return 'text-red-600 font-medium';
    return 'text-slate-500';
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Выдать любую подписку бесплатно
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Выдайте доступ на любой срок и с любым названием (также в боте:
            <code className="font-mono ml-1">/grant @username 7</code>,{' '}
            <code className="font-mono">/grant @username 30 VIP</code> или{' '}
            <code className="font-mono">/grant @username навсегда</code>)
          </p>
        </div>

        <form
          onSubmit={handleGrantFree}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label
              htmlFor="grant-target"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              @username или числовой Telegram ID
            </label>
            <input
              id="grant-target"
              type="text"
              value={grantTarget}
              onChange={(e) => setGrantTarget(e.target.value)}
              placeholder="@guest_user или 123456789"
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="grant-days"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Срок (дней)
            </label>
            <input
              id="grant-days"
              type="number"
              min="1"
              value={grantDays}
              onChange={(e) => setGrantDays(e.target.value)}
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="grant-plan-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Название (необяз.)
            </label>
            <input
              id="grant-plan-name"
              type="text"
              value={grantPlanName}
              onChange={(e) => setGrantPlanName(e.target.value)}
              placeholder="Напр. VIP Неделя"
              className="w-full min-h-[42px] text-base sm:text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              Выдать подписку
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">Быстрый срок:</span>
          {[
            { label: '1 день', days: '1', name: 'Тест · 1 день' },
            { label: '7 дней (неделя)', days: '7', name: 'Подписка · 1 неделя' },
            { label: '30 дней (месяц)', days: '30', name: 'Подписка · 1 месяц' },
            { label: '90 дней', days: '90', name: 'Подписка · 3 месяца' },
            { label: 'Навсегда', days: '3650', name: 'Безлимит (навсегда)' },
          ].map((preset) => (
            <button
              key={preset.days}
              type="button"
              onClick={() => {
                setGrantDays(preset.days);
                setGrantPlanName(preset.name);
              }}
              className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {grantError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-600">
            {grantError}
          </p>
        )}
        {grantSuccess && (
          <p className="mt-3 text-xs font-medium text-emerald-700">
            {grantSuccess}
          </p>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-blue-700" />
              Рассылка новостей по базе
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Отправляет сообщение жирным курсивом выбранной аудитории (в чате также работает <code className="font-mono">/broadcast текст</code>). Напоминания за 1 день до конца подписки уходят автоматически.
            </p>
          </div>
        </div>

        <form onSubmit={handleBroadcastSubmit} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-8">
              <label htmlFor="broadcast-text" className="sr-only">
                Текст рассылки
              </label>
              <textarea
                id="broadcast-text"
                rows={3}
                value={broadcastMsg}
                onChange={(e) => setBroadcastMsg(e.target.value)}
                placeholder="Например: Добавили фильтры палиндромов и мгновенные уведомления! Пробуйте /filters"
                className="w-full text-sm px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>

            <div className="md:col-span-4 flex flex-col justify-between gap-2.5">
              <div>
                <label
                  htmlFor="broadcast-audience"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Аудитория
                </label>
                <select
                  id="broadcast-audience"
                  value={broadcastAudience}
                  onChange={(e) =>
                    setBroadcastAudience(e.target.value as BroadcastAudience)
                  }
                  className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                >
                  <option value="all">Все пользователи ({store.users.length})</option>
                  <option value="subscribed">Только с активной подпиской</option>
                  <option value="unsubscribed">Только без подписки</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeFindBtn}
                    onChange={(e) => setIncludeFindBtn(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Кнопка «🔎 Искать»
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeBuyBtn}
                    onChange={(e) => setIncludeBuyBtn(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Кнопка «💳 Подписка»
                </label>
              </div>

              <button
                type="submit"
                disabled={broadcastSending || !broadcastMsg.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {broadcastSending ? 'Отправляю…' : 'Отправить рассылку'}
              </button>
            </div>
          </div>
        </form>

        {broadcastError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-600">
            {broadcastError}
          </p>
        )}
        {broadcastFeedback && (
          <p className="mt-3 text-xs font-medium text-emerald-700">
            {broadcastFeedback}
          </p>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Пользователи и подписки ({store.users.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Выдавайте или отзывайте платный доступ по Telegram ID
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="users-search" className="sr-only">
              Поиск пользователей
            </label>
              <input
              id="users-search"
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Поиск по @username или ID…"
              className="w-full min-h-[40px] text-base sm:text-sm pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
        </div>

      {/* Mobile User Cards (< md) */}
      <div className="md:hidden divide-y divide-slate-100">
        {filtered.map((user) => {
          const status = getStatusInfo(user);
          return (
            <div key={user.telegramId} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 truncate">
                    @{user.username}
                  </div>
                  <div className="text-xs text-slate-500">
                    {user.firstName} · <span className="font-mono">{user.telegramId}</span>
                  </div>
                </div>
                <span className={`text-xs shrink-0 ${toneClass(status.tone)}`}>
                  {status.label}
                </span>
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Поисков: {user.totalSearches} · Оплачено: {user.starsSpent} ⭐
                {user.activePlanName ? ` · ${user.activePlanName}` : ''}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    void grantUserAccess(
                      user.telegramId,
                      7,
                      'Подписка · 1 неделя',
                    ).then((r) => onStoreUpdate(r.store))
                  }
                  className="px-3 min-h-[36px] text-xs font-medium bg-blue-50 text-blue-700 rounded-lg"
                >
                  +7 дн.
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void grantUserAccess(
                      user.telegramId,
                      30,
                      'Подписка · 1 месяц',
                    ).then((r) => onStoreUpdate(r.store))
                  }
                  className="px-3 min-h-[36px] text-xs font-medium bg-blue-50 text-blue-700 rounded-lg"
                >
                  +30 дн.
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void grantUserAccess(
                      user.telegramId,
                      3650,
                      'Безлимит (навсегда)',
                    ).then((r) => onStoreUpdate(r.store))
                  }
                  className="px-3 min-h-[36px] text-xs font-medium bg-emerald-50 text-emerald-700 rounded-lg"
                >
                  Навсегда
                </button>
                {user.subscriptionExpiresAt && user.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() =>
                      void revokeUserAccess(user.telegramId).then((r) =>
                        onStoreUpdate(r.store),
                      )
                    }
                    className="px-3 min-h-[36px] text-xs font-medium bg-red-50 text-red-600 rounded-lg"
                  >
                    Сбросить
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void updateUserRole(user.telegramId, {
                      role: user.role === 'admin' ? 'user' : 'admin',
                    }).then((r) => onStoreUpdate(r.store))
                  }
                  className="px-3 min-h-[36px] text-xs font-medium bg-slate-100 text-slate-700 rounded-lg"
                >
                  {user.role === 'admin' ? 'Снять админа' : 'Админ'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
              <th className="py-2.5 px-5">Пользователь</th>
              <th className="py-2.5 px-4">Telegram ID</th>
              <th className="py-2.5 px-4">Статус подписки</th>
              <th className="py-2.5 px-4 text-right">Поисков</th>
              <th className="py-2.5 px-4 text-right">Оплачено ⭐</th>
              <th className="py-2.5 px-5 text-right">Управление</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.map((user) => {
              const status = getStatusInfo(user);
              return (
                <tr key={user.telegramId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5">
                    <div className="font-medium text-slate-900">
                      @{user.username}
                    </div>
                    <div className="text-xs text-slate-500">
                      {user.firstName}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                    {user.telegramId}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`text-xs ${toneClass(status.tone)}`}>
                      {status.label}
                    </span>
                    {user.activePlanName && (
                      <div className="text-xs text-slate-400">
                        {user.activePlanName}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {user.totalSearches}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {user.starsSpent} ⭐
                  </td>
                  <td className="py-3 px-5 text-right">
                    <div className="inline-flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void grantUserAccess(
                            user.telegramId,
                            7,
                            'Подписка · 1 неделя',
                          ).then((r) => onStoreUpdate(r.store))
                        }
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        +7 дн.
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void grantUserAccess(
                            user.telegramId,
                            30,
                            'Подписка · 1 месяц',
                          ).then((r) => onStoreUpdate(r.store))
                        }
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        +30 дн.
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void grantUserAccess(
                            user.telegramId,
                            3650,
                            'Безлимит (навсегда)',
                          ).then((r) => onStoreUpdate(r.store))
                        }
                        className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Навсегда
                      </button>
                      {user.subscriptionExpiresAt && user.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            void revokeUserAccess(user.telegramId).then((r) =>
                              onStoreUpdate(r.store),
                            )
                          }
                          className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
                        >
                          Сбросить
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void updateUserRole(user.telegramId, {
                            role: user.role === 'admin' ? 'user' : 'admin',
                          }).then((r) => onStoreUpdate(r.store))
                        }
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                      >
                        {user.role === 'admin' ? 'Снять админа' : 'Сделать админом'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
    </div>
  );
}
