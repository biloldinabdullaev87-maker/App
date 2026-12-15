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
import { MagneticActionButton, SpotlightSurface } from './ui/motionPrimitives';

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
    if (tone === 'green') return 'text-emerald-700 dark:text-emerald-400 font-semibold';
    if (tone === 'amber') return 'text-amber-600 dark:text-amber-300 font-semibold';
    if (tone === 'red') return 'text-rose-600 dark:text-rose-400 font-semibold';
    return 'text-[#6E6E73] dark:text-white/50';
  };

  return (
    <div className="space-y-6">
      <SpotlightSurface className="mp-panel-card p-5">
        <div className="mb-3">
          <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
            Выдать любую подписку бесплатно
          </h2>
          <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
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
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              @username или числовой Telegram ID
            </label>
            <input
              id="grant-target"
              type="text"
              value={grantTarget}
              onChange={(e) => setGrantTarget(e.target.value)}
              placeholder="@guest_user или 123456789"
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="grant-days"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Срок (дней)
            </label>
            <input
              id="grant-days"
              type="number"
              min="1"
              value={grantDays}
              onChange={(e) => setGrantDays(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="grant-plan-name"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Название (необяз.)
            </label>
            <input
              id="grant-plan-name"
              type="text"
              value={grantPlanName}
              onChange={(e) => setGrantPlanName(e.target.value)}
              placeholder="Напр. VIP Неделя"
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            />
          </div>
          <div className="sm:col-span-3">
            <MagneticActionButton
              type="submit"
              className="mp-btn-primary w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[14px] whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              Выдать подписку
            </MagneticActionButton>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[#6E6E73] dark:text-white/55 mr-1">
            Быстрый срок:
          </span>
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
              className="ios-btn mp-btn-secondary px-2.5 py-1 min-h-[32px] text-xs font-semibold rounded-[10px]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {grantError && (
          <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {grantError}
          </p>
        )}
        {grantSuccess && (
          <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {grantSuccess}
          </p>
        )}
      </SpotlightSurface>

      <SpotlightSurface className="mp-panel-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#536DFF]" />
              Рассылка новостей по базе
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
              Отправляет сообщение выбранной аудитории (в чате также работает{' '}
              <code className="font-mono">/broadcast текст</code>). Напоминания за 1 день до конца подписки уходят автоматически.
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
                className="mp-panel-input w-full text-sm px-3.5 py-2.5"
              />
            </div>

            <div className="md:col-span-4 flex flex-col justify-between gap-2.5">
              <div>
                <label
                  htmlFor="broadcast-audience"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Аудитория
                </label>
                <select
                  id="broadcast-audience"
                  value={broadcastAudience}
                  onChange={(e) =>
                    setBroadcastAudience(e.target.value as BroadcastAudience)
                  }
                  className="mp-panel-input w-full text-sm px-3 py-2 min-h-[40px]"
                >
                  <option value="all">Все пользователи ({store.users.length})</option>
                  <option value="subscribed">Только с активной подпиской</option>
                  <option value="unsubscribed">Только без подписки</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-[#6E6E73] dark:text-white/75">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeFindBtn}
                    onChange={(e) => setIncludeFindBtn(e.target.checked)}
                    className="rounded border-black/25 dark:border-white/25 accent-[#536DFF]"
                  />
                  Кнопка «🔎 Искать»
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeBuyBtn}
                    onChange={(e) => setIncludeBuyBtn(e.target.checked)}
                    className="rounded border-black/25 dark:border-white/25 accent-[#536DFF]"
                  />
                  Кнопка «💳 Подписка»
                </label>
              </div>

              <MagneticActionButton
                type="submit"
                disabled={broadcastSending || !broadcastMsg.trim()}
                className="mp-btn-primary w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] text-sm font-semibold rounded-[14px] disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {broadcastSending ? 'Отправляю…' : 'Отправить рассылку'}
              </MagneticActionButton>
            </div>
          </div>
        </form>

        {broadcastError && (
          <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {broadcastError}
          </p>
        )}
        {broadcastFeedback && (
          <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {broadcastFeedback}
          </p>
        )}
      </SpotlightSurface>

      <section className="mp-panel-card overflow-hidden">
        <div className="px-5 py-4 border-b border-black/[0.07] dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
              Пользователи и подписки ({store.users.length})
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
              Выдавайте или отзывайте платный доступ по Telegram ID
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6E6E73] dark:text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="users-search" className="sr-only">
              Поиск пользователей
            </label>
            <input
              id="users-search"
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Поиск по @username или ID…"
              className="mp-panel-input w-full min-h-[40px] text-base sm:text-sm pl-9 pr-3 py-1.5"
            />
          </div>
        </div>

        {/* Mobile User Cards (< md) */}
        <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {filtered.map((user) => {
            const status = getStatusInfo(user);
            return (
              <div key={user.telegramId} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#111113] dark:text-white truncate">
                      @{user.username}
                    </div>
                    <div className="text-xs text-[#6E6E73] dark:text-white/55">
                      {user.firstName} · <span className="font-mono">{user.telegramId}</span>
                    </div>
                  </div>
                  <span className={`text-xs shrink-0 ${toneClass(status.tone)}`}>
                    {status.label}
                  </span>
                </div>
                <div className="text-xs text-[#6E6E73] dark:text-white/55 font-mono tabular-nums">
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
                    className="ios-btn mp-btn-secondary px-3 min-h-[36px] text-xs font-semibold rounded-[12px]"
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
                    className="ios-btn mp-btn-secondary px-3 min-h-[36px] text-xs font-semibold rounded-[12px]"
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
                    className="ios-btn mp-btn-primary px-3 min-h-[36px] text-xs font-semibold rounded-[12px]"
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
                      className="ios-btn px-3 min-h-[36px] text-xs font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/20 rounded-[12px]"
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
                    className="ios-btn mp-btn-secondary px-3 min-h-[36px] text-xs font-semibold rounded-[12px]"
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
              <tr className="border-b border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#6E6E73] dark:text-white/55">
                <th className="py-3 px-5">Пользователь</th>
                <th className="py-3 px-4">Telegram ID</th>
                <th className="py-3 px-4">Статус подписки</th>
                <th className="py-3 px-4 text-right">Поисков</th>
                <th className="py-3 px-4 text-right">Оплачено ⭐</th>
                <th className="py-3 px-5 text-right">Управление</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
              {filtered.map((user) => {
                const status = getStatusInfo(user);
                return (
                  <tr
                    key={user.telegramId}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 px-5">
                      <div className="font-semibold text-[#111113] dark:text-white">
                        @{user.username}
                      </div>
                      <div className="text-xs text-[#6E6E73] dark:text-white/55">
                        {user.firstName}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#6E6E73] dark:text-white/70 tabular-nums">
                      {user.telegramId}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-xs ${toneClass(status.tone)}`}>
                        {status.label}
                      </span>
                      {user.activePlanName && (
                        <div className="text-xs text-[#6E6E73] dark:text-white/45">
                          {user.activePlanName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
                      {user.totalSearches}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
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
                          className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap"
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
                          className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap"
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
                          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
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
                            className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap"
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
                          className="text-xs font-medium text-[#6E6E73] dark:text-white/60 hover:text-[#111113] dark:hover:text-white hover:underline whitespace-nowrap"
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
