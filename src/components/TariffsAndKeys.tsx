import { useRef, useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import {
  deleteAccessKey,
  deleteTariff,
  extractApiErrorMessage,
  generateAccessKey,
  saveTariff,
  toggleAccessKey,
} from '../api';
import type { BotStoreData } from '../bot/types';
import { useToast } from './ui/ToastProvider';
import {
  BorderBeam,
  MagneticActionButton,
  SpotlightSurface,
} from './ui/motionPrimitives';
import {
  validateIntRange,
  validateKeyActivationInput,
  validatePositiveNumberRange,
} from '../utils/reliability';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
}

export function TariffsAndKeys({ store, onStoreUpdate }: Props) {
  const { showToast } = useToast();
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
  const [tariffError, setTariffError] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [busyTariffForm, setBusyTariffForm] = useState(false);
  const [busyKeyForm, setBusyKeyForm] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const lockRef = useRef<Set<string>>(new Set());

  const acquireLock = (key: string): boolean => {
    if (lockRef.current.has(key)) return false;
    lockRef.current.add(key);
    setPendingIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    return true;
  };

  const releaseLock = (key: string) => {
    lockRef.current.delete(key);
    setPendingIds((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const handleAddTariff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acquireLock('tariff:create')) return;
    setTariffError(null);

    const trimmedName = planName.trim();
    if (!trimmedName || trimmedName.length > 60) {
      releaseLock('tariff:create');
      const msg = 'Укажите название тарифа (от 1 до 60 символов).';
      setTariffError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const daysCheck = validateIntRange(planDays, 1, 36500, 'Срок (дней)');
    if (!daysCheck.ok || daysCheck.value === undefined) {
      releaseLock('tariff:create');
      const msg = daysCheck.error || 'Некорректный срок';
      setTariffError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    const starsCheck = validateIntRange(planStars, 1, 1_000_000, 'Цена Stars');
    if (!starsCheck.ok || starsCheck.value === undefined) {
      releaseLock('tariff:create');
      const msg = starsCheck.error || 'Некорректная цена Stars';
      setTariffError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    let usdtVal: number | undefined;
    if (planUsdt.trim()) {
      const usdtCheck = validatePositiveNumberRange(planUsdt, 0.1, 1_000_000, 'Цена USDT');
      if (!usdtCheck.ok || usdtCheck.value === undefined) {
        releaseLock('tariff:create');
        const msg = usdtCheck.error || 'Некорректная цена USDT';
        setTariffError(msg);
        showToast(msg, { kind: 'error' });
        return;
      }
      usdtVal = usdtCheck.value;
    }

    const rubCheck = validateIntRange(planRub, 1, 10_000_000, 'Цена ₽');
    if (!rubCheck.ok || rubCheck.value === undefined) {
      releaseLock('tariff:create');
      const msg = rubCheck.error || 'Некорректная цена в рублях';
      setTariffError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    setBusyTariffForm(true);
    try {
      const res = await saveTariff({
        name: trimmedName,
        audience: planAudience.trim() || 'Полный доступ к /find',
        durationDays: daysCheck.value,
        starsPrice: starsCheck.value,
        usdtPrice: usdtVal,
        rubPrice: rubCheck.value,
        active: true,
      });
      onStoreUpdate(res.store);
      setPlanName('');
      setPlanAudience('');
      showToast(`Тариф «${trimmedName}» создан`, { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Ошибка создания тарифа');
      setTariffError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('tariff:create');
      setBusyTariffForm(false);
    }
  };

  const handleToggleTariffActive = async (id: string) => {
    const key = `tariff-toggle:${id}`;
    if (!acquireLock(key)) return;
    const target = store.tariffs.find((t) => t.id === id);
    if (!target) {
      releaseLock(key);
      return;
    }
    const snapshot = store;
    const nextActive = !target.active;
    onStoreUpdate({
      ...store,
      tariffs: store.tariffs.map((t) =>
        t.id === id ? { ...t, active: nextActive } : t,
      ),
    });
    try {
      const res = await saveTariff({ ...target, active: nextActive });
      onStoreUpdate(res.store);
      showToast(
        nextActive ? `Тариф «${target.name}» включён` : `Тариф «${target.name}» приостановлен`,
        { kind: 'info' },
      );
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось обновить тариф'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleDeleteTariff = async (id: string, name: string) => {
    const key = `tariff-del:${id}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      tariffs: store.tariffs.filter((t) => t.id !== id),
    });
    try {
      const res = await deleteTariff(id);
      onStoreUpdate(res.store);
      showToast(`Тариф «${name}» удалён`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось удалить тариф'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acquireLock('key:create')) return;
    setKeyError(null);

    let customDaysVal: number | undefined;
    if (keyTariffId === 'custom') {
      const daysCheck = validateIntRange(keyCustomDays, 1, 36500, 'Срок (дней)');
      if (!daysCheck.ok || daysCheck.value === undefined) {
        releaseLock('key:create');
        const msg = daysCheck.error || 'Некорректный срок ключа';
        setKeyError(msg);
        showToast(msg, { kind: 'error' });
        return;
      }
      customDaysVal = daysCheck.value;
    }

    const usesCheck = validateIntRange(keyMaxUses, 1, 10_000, 'Активаций');
    if (!usesCheck.ok || usesCheck.value === undefined) {
      releaseLock('key:create');
      const msg = usesCheck.error || 'Некорректное число активаций';
      setKeyError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    let cleanedCode: string | undefined;
    if (customCode.trim()) {
      const codeCheck = validateKeyActivationInput(customCode);
      if (!codeCheck.ok || !codeCheck.value) {
        releaseLock('key:create');
        const msg = codeCheck.error || 'Некорректный формат кода';
        setKeyError(msg);
        showToast(msg, { kind: 'error' });
        return;
      }
      cleanedCode = codeCheck.value;
    }

    setBusyKeyForm(true);
    try {
      const res = await generateAccessKey({
        tariffId: keyTariffId,
        durationDays: customDaysVal,
        maxUses: usesCheck.value,
        customCode: cleanedCode,
      });
      onStoreUpdate(res.store);
      setCustomCode('');
      showToast('Ключ доступа создан', { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Ошибка создания ключа');
      setKeyError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('key:create');
      setBusyKeyForm(false);
    }
  };

  const handleToggleKey = async (id: string) => {
    const key = `key-toggle:${id}`;
    if (!acquireLock(key)) return;
    const target = store.keys.find((k) => k.id === id);
    if (!target) {
      releaseLock(key);
      return;
    }
    const snapshot = store;
    const nextActive = !target.active;
    onStoreUpdate({
      ...store,
      keys: store.keys.map((k) => (k.id === id ? { ...k, active: nextActive } : k)),
    });
    try {
      const res = await toggleAccessKey(id);
      onStoreUpdate(res.store);
      showToast(
        nextActive ? `Ключ ${target.code} включён` : `Ключ ${target.code} отключён`,
        { kind: 'info' },
      );
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось обновить ключ'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleDeleteKey = async (id: string, code: string) => {
    const key = `key-del:${id}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      keys: store.keys.filter((k) => k.id !== id),
    });
    try {
      const res = await deleteAccessKey(id);
      onStoreUpdate(res.store);
      showToast(`Ключ ${code} удалён`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось удалить ключ'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
      showToast(`Ключ ${code} скопирован`, { kind: 'success' });
    } catch {
      showToast('Не удалось скопировать ключ', { kind: 'error' });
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
                    disabled={pendingIds.has(`tariff-toggle:${tariff.id}`)}
                    onClick={() => void handleToggleTariffActive(tariff.id)}
                    className="min-h-[36px] text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap disabled:opacity-40"
                  >
                    {tariff.active ? 'Приостановить' : 'Включить'}
                  </button>
                  <button
                    type="button"
                    disabled={pendingIds.has(`tariff-del:${tariff.id}`)}
                    onClick={() => void handleDeleteTariff(tariff.id, tariff.name)}
                    aria-label={`Удалить тариф ${tariff.name}`}
                    className="w-10 h-10 flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10 transition-colors disabled:opacity-40"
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
              disabled={busyTariffForm}
              className="mp-btn-primary w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[14px] whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {busyTariffForm ? 'Создаю…' : 'Добавить'}
            </MagneticActionButton>
          </div>
        </form>
        {tariffError && (
          <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {tariffError}
          </p>
        )}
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
                disabled={busyKeyForm}
                className="mp-btn-primary w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[14px] whitespace-nowrap disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {busyKeyForm ? 'Создаю…' : 'Создать ключ'}
              </MagneticActionButton>
            </div>
          </form>

          {keyError && (
            <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {keyError}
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
                    className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6E6E73] dark:text-white/50 hover:text-[#111113] dark:hover:text-white rounded-[12px] shrink-0"
                  >
                    {copiedId === k.id ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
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
                  disabled={pendingIds.has(`key-toggle:${k.id}`)}
                  onClick={() => void handleToggleKey(k.id)}
                  className="ios-btn mp-btn-secondary px-3.5 min-h-[44px] text-xs font-semibold rounded-[12px] disabled:opacity-40"
                >
                  {k.active ? 'Отключить' : 'Включить'}
                </button>
                <button
                  type="button"
                  disabled={pendingIds.has(`key-del:${k.id}`)}
                  onClick={() => void handleDeleteKey(k.id, k.code)}
                  aria-label={`Удалить ключ ${k.code}`}
                  className="ml-auto w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10 disabled:opacity-40"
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
                        className="p-1.5 text-[#6E6E73] dark:text-white/45 hover:text-[#111113] dark:hover:text-white rounded-[8px]"
                      >
                        {copiedId === k.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
                        disabled={pendingIds.has(`key-toggle:${k.id}`)}
                        onClick={() => void handleToggleKey(k.id)}
                        className="text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline whitespace-nowrap disabled:opacity-40"
                      >
                        {k.active ? 'Отключить' : 'Включить'}
                      </button>
                      <button
                        type="button"
                        disabled={pendingIds.has(`key-del:${k.id}`)}
                        onClick={() => void handleDeleteKey(k.id, k.code)}
                        aria-label={`Удалить ключ ${k.code}`}
                        className="p-1.5 text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[10px] hover:bg-rose-500/10 disabled:opacity-40"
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
