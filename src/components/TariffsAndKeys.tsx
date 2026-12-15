import { useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import {
  deleteAccessKey,
  deleteTariff,
  generateAccessKey,
  saveTariff,
  toggleAccessKey,
} from '../api';
import type { BotStoreData } from '../bot/types';
import {
  BorderBeam,
  MagneticActionButton,
  SpotlightSurface,
} from './ui/motionPrimitives';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
}

export function TariffsAndKeys({ store, onStoreUpdate }: Props) {
  const [planName, setPlanName] = useState('');
  const [planAudience, setPlanAudience] = useState('');
  const [planDays, setPlanDays] = useState('7');
  const [planStars, setPlanStars] = useState('25');
  const [planUsdt, setPlanUsdt] = useState('0.5');
  const [planRub, setPlanRub] = useState('50');

  const [keyTariffId, setKeyTariffId] = useState(
    store.tariffs[0]?.id || 'plan_week',
  );
  const [keyCustomDays, setKeyCustomDays] = useState('14');
  const [keyMaxUses, setKeyMaxUses] = useState('1');
  const [customCode, setCustomCode] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAddTariff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!planName.trim()) {
      setError('Укажите название тарифа.');
      return;
    }
    try {
      const parsedUsdt = Number(planUsdt.replace(',', '.'));
      const res = await saveTariff({
        name: planName.trim(),
        audience: planAudience.trim() || 'Полный доступ к /find',
        durationDays: Number(planDays) || 7,
        starsPrice: Number(planStars) || 100,
        usdtPrice: parsedUsdt > 0 ? parsedUsdt : undefined,
        rubPrice: Number(planRub) || 200,
        active: true,
      });
      onStoreUpdate(res.store);
      setPlanName('');
      setPlanAudience('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания тарифа');
    }
  };

  const handleToggleTariffActive = async (id: string) => {
    const target = store.tariffs.find((t) => t.id === id);
    if (!target) return;
    const res = await saveTariff({ ...target, active: !target.active });
    onStoreUpdate(res.store);
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await generateAccessKey({
        tariffId: keyTariffId,
        durationDays:
          keyTariffId === 'custom'
            ? Math.max(1, Number(keyCustomDays) || 7)
            : undefined,
        maxUses: Number(keyMaxUses) || 1,
        customCode: customCode.trim() || undefined,
      });
      onStoreUpdate(res.store);
      setCustomCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания ключа');
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard fallback ignored in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      {/* Tariffs grid + create form */}
      <section className="mp-panel-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
              Тарифы платного доступа
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
              Оплата принимается внутри Telegram через Stars (XTR), криптовалютой
              через @CryptoBot (USDT / TON) или по ключам активации
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {store.tariffs.map((tariff) => {
            const featured = tariff.durationDays >= 30;
            return (
              <SpotlightSurface
                key={tariff.id}
                className="relative rounded-[20px] border border-black/[0.08] dark:border-white/[0.11] bg-black/[0.025] dark:bg-white/[0.04] p-4 flex flex-col justify-between gap-4"
              >
                {featured && (
                  <BorderBeam
                    colorFrom="#536DFF"
                    colorTo="#7965FF"
                    duration={12}
                  />
                )}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="ios-title text-sm font-bold text-[#111113] dark:text-white">
                      {tariff.name}
                    </h3>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        tariff.active
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#6E6E73] dark:text-white/40'
                      }`}
                    >
                      {tariff.active ? 'Активен' : 'Скрыт'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-1">
                    {tariff.audience}
                  </p>
                  <div className="mt-3 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-xl font-bold text-[#111113] dark:text-white">
                      {tariff.starsPrice} ⭐
                    </span>
                    {typeof tariff.usdtPrice === 'number' &&
                      tariff.usdtPrice > 0 && (
                        <span className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF]">
                          · {tariff.usdtPrice} USDT
                        </span>
                      )}
                    <span className="text-xs text-[#6E6E73] dark:text-white/55">
                      / {tariff.durationDays} дн.
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleTariffActive(tariff.id)}
                    className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap"
                  >
                    {tariff.active ? 'Приостановить' : 'Включить'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteTariff(tariff.id).then((r) =>
                        onStoreUpdate(r.store),
                      )
                    }
                    aria-label={`Удалить тариф ${tariff.name}`}
                    className="p-1.5 text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[10px] hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </SpotlightSurface>
            );
          })}
        </div>

        <form
          onSubmit={handleAddTariff}
          className="pt-4 border-t border-black/[0.07] dark:border-white/[0.09] grid grid-cols-2 md:grid-cols-12 gap-3 items-end"
        >
          <div className="col-span-2 md:col-span-3">
            <label
              htmlFor="plan-name"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Новый тариф
            </label>
            <input
              id="plan-name"
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="Напр. Профи · 14 дней"
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            />
          </div>
          <div className="col-span-2 md:col-span-2">
            <label
              htmlFor="plan-audience"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Описание
            </label>
            <input
              id="plan-audience"
              type="text"
              value={planAudience}
              onChange={(e) => setPlanAudience(e.target.value)}
              placeholder="Для частых поисков"
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2"
            />
          </div>
          <div className="col-span-1 md:col-span-1">
            <label
              htmlFor="plan-days"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Дней
            </label>
            <input
              id="plan-days"
              type="number"
              min="1"
              value={planDays}
              onChange={(e) => setPlanDays(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="col-span-1 md:col-span-1">
            <label
              htmlFor="plan-stars"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Stars ⭐
            </label>
            <input
              id="plan-stars"
              type="number"
              min="1"
              value={planStars}
              onChange={(e) => setPlanStars(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="col-span-1 md:col-span-1">
            <label
              htmlFor="plan-usdt"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              USDT
            </label>
            <input
              id="plan-usdt"
              type="number"
              step="0.1"
              min="0.1"
              value={planUsdt}
              onChange={(e) => setPlanUsdt(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="col-span-1 md:col-span-2">
            <label
              htmlFor="plan-rub"
              className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
            >
              Цена ₽
            </label>
            <input
              id="plan-rub"
              type="number"
              min="1"
              value={planRub}
              onChange={(e) => setPlanRub(e.target.value)}
              className="mp-panel-input w-full min-h-[42px] text-base sm:text-sm px-3 py-2 tabular-nums"
            />
          </div>
          <div className="col-span-2 md:col-span-2">
            <MagneticActionButton
              type="submit"
              className="mp-btn-primary w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[14px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Добавить
            </MagneticActionButton>
          </div>
        </form>
      </section>

      {/* Access Keys generator & list */}
      <section className="mp-panel-card overflow-hidden">
        <div className="p-5 border-b border-black/[0.07] dark:border-white/[0.09]">
          <div className="mb-4">
            <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
              Ключи доступа (/activate)
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
              Создавайте ключи для ручной продажи через карту, СБП или крипту
            </p>
          </div>

          <form
            onSubmit={handleGenerateKey}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className={keyTariffId === 'custom' ? 'md:col-span-3' : 'md:col-span-4'}>
              <label
                htmlFor="key-tariff"
                className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
              >
                Тариф для ключа
              </label>
              <select
                id="key-tariff"
                value={keyTariffId}
                onChange={(e) => setKeyTariffId(e.target.value)}
                className="mp-panel-input w-full min-h-[42px] text-sm px-3 py-2"
              >
                {store.tariffs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.durationDays} дн.)
                  </option>
                ))}
                <option value="custom">Свой срок (любые дни)</option>
              </select>
            </div>
            {keyTariffId === 'custom' && (
              <div className="md:col-span-2">
                <label
                  htmlFor="key-custom-days"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Срок (дней)
                </label>
                <input
                  id="key-custom-days"
                  type="number"
                  min="1"
                  value={keyCustomDays}
                  onChange={(e) => setKeyCustomDays(e.target.value)}
                  className="mp-panel-input w-full min-h-[42px] text-sm px-3 py-2 tabular-nums"
                />
              </div>
            )}
            <div className="md:col-span-2">
              <label
                htmlFor="key-uses"
                className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
              >
                Активаций
              </label>
              <input
                id="key-uses"
                type="number"
                min="1"
                value={keyMaxUses}
                onChange={(e) => setKeyMaxUses(e.target.value)}
                className="mp-panel-input w-full min-h-[42px] text-sm px-3 py-2 tabular-nums"
              />
            </div>
            <div className={keyTariffId === 'custom' ? 'md:col-span-3' : 'md:col-span-4'}>
              <label
                htmlFor="key-custom"
                className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
              >
                Свой код (необязательно)
              </label>
              <input
                id="key-custom"
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder="Автогенерация PACK-..."
                className="mp-panel-input w-full min-h-[42px] text-sm font-mono px-3 py-2 uppercase"
              />
            </div>
            <div className="md:col-span-2">
              <MagneticActionButton
                type="submit"
                className="mp-btn-primary w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[14px] whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                Создать ключ
              </MagneticActionButton>
            </div>
          </form>

          {error && (
            <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {store.keys.map((k) => (
            <div key={k.id} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono font-semibold text-sm text-[#111113] dark:text-white truncate">
                    {k.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyCode(k.id, k.code)}
                    aria-label={`Скопировать ключ ${k.code}`}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center text-[#6E6E73] dark:text-white/50 hover:text-[#111113] dark:hover:text-white rounded shrink-0"
                  >
                    {copiedId === k.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    k.active
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#6E6E73] dark:text-white/40'
                  }`}
                >
                  {k.active ? 'Активен' : 'Выкл.'}
                </span>
              </div>
              <div className="text-xs text-[#6E6E73] dark:text-white/55">
                {k.tariffName} · Использован: {k.usedCount} / {k.maxUses}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    void toggleAccessKey(k.id).then((r) => onStoreUpdate(r.store))
                  }
                  className="ios-btn mp-btn-secondary px-3 min-h-[36px] text-xs font-semibold rounded-[12px]"
                >
                  {k.active ? 'Отключить' : 'Включить'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteAccessKey(k.id).then((r) => onStoreUpdate(r.store))
                  }
                  aria-label={`Удалить ключ ${k.code}`}
                  className="ml-auto min-w-[36px] min-h-[36px] flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#6E6E73] dark:text-white/55">
                <th className="py-3 px-5">Код ключа</th>
                <th className="py-3 px-4">Тариф</th>
                <th className="py-3 px-4 text-right">Использован</th>
                <th className="py-3 px-4">Статус</th>
                <th className="py-3 px-5 text-right">Управление</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
              {store.keys.map((k) => (
                <tr
                  key={k.id}
                  className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                >
                  <td className="py-3 px-5 font-mono font-semibold text-[#111113] dark:text-white">
                    <div className="flex items-center gap-2">
                      <span>{k.code}</span>
                      <button
                        type="button"
                        onClick={() => void copyCode(k.id, k.code)}
                        aria-label={`Скопировать ключ ${k.code}`}
                        className="p-1 text-[#6E6E73] dark:text-white/45 hover:text-[#111113] dark:hover:text-white rounded"
                      >
                        {copiedId === k.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[#6E6E73] dark:text-white/70">
                    {k.tariffName}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
                    {k.usedCount} / {k.maxUses}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-semibold ${
                        k.active
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#6E6E73] dark:text-white/40'
                      }`}
                    >
                      {k.active ? 'Активен' : 'Исчерпан / выкл.'}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleAccessKey(k.id).then((r) =>
                            onStoreUpdate(r.store),
                          )
                        }
                        className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap"
                      >
                        {k.active ? 'Отключить' : 'Включить'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteAccessKey(k.id).then((r) =>
                            onStoreUpdate(r.store),
                          )
                        }
                        aria-label={`Удалить ключ ${k.code}`}
                        className="p-1.5 text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[10px] hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
