import { useDeferredValue, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addPackEntry,
  addPanelWatchlist,
  checkPanelWatchlist,
  deletePackEntry,
  deleteSavedUsername,
  extractApiErrorMessage,
  importPackBulk,
  lockUsernameCheck,
  removePanelWatchlist,
  skipUsernameCheck,
} from '../api';
import type { BotStoreData } from '../bot/types';
import { useToast } from './ui/ToastProvider';
import {
  AnimatedSegmentedControl,
  MagneticActionButton,
  SpotlightSurface,
} from './ui/motionPrimitives';
import {
  validatePositiveNumberRange,
  validateUsernameQuery,
} from '../utils/reliability';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
}

type SubView = 'pack' | 'checks' | 'saved' | 'watchlist';

export function PackManager({ store, onStoreUpdate }: Props) {
  const { showToast } = useToast();
  const [subView, setSubView] = useState<SubView>('pack');
  const [watchInput, setWatchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);
  const [username, setUsername] = useState('');
  const [category, setCategory] = useState('5-букв сочетание');
  const [note, setNote] = useState('');
  const [estimateTon, setEstimateTon] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState('Импорт пачки');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const lockRef = useRef<Set<string>>(new Set());

  const acquireLock = (key: string): boolean => {
    if (lockRef.current.has(key)) return false;
    lockRef.current.add(key);
    setPendingKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    return true;
  };

  const releaseLock = (key: string) => {
    lockRef.current.delete(key);
    setPendingKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const q = deferredSearch.trim().toLowerCase();

  const filteredPack = store.pack.filter((item) => {
    if (!q) return true;
    return (
      item.username.toLowerCase().includes(q) ||
      item.displayValue.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q)
    );
  });

  const filteredChecks = store.checks.filter((item) => {
    if (!q) return true;
    return (
      item.username.toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q) ||
      item.status.toLowerCase().includes(q)
    );
  });

  const filteredSaved = store.saved.filter((item) => {
    if (!q) return true;
    return item.username.toLowerCase().includes(q);
  });

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acquireLock('pack:add')) return;
    setError(null);
    setStatusMsg(null);

    const validHandle = validateUsernameQuery(username);
    if (!validHandle.ok || !validHandle.value) {
      releaseLock('pack:add');
      const msg = validHandle.error || 'Укажите корректный @username';
      setError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }

    let tonVal: number | null = null;
    if (estimateTon.trim()) {
      const tonCheck = validatePositiveNumberRange(estimateTon, 0, 1_000_000, 'Оценка TON');
      if (!tonCheck.ok || tonCheck.value === undefined) {
        releaseLock('pack:add');
        const msg = tonCheck.error || 'Некорректная оценка TON';
        setError(msg);
        showToast(msg, { kind: 'error' });
        return;
      }
      tonVal = tonCheck.value;
    }

    setBusy(true);
    try {
      const res = await addPackEntry({
        username: `@${validHandle.value}`,
        category: category.trim() || 'Основная пачка',
        note: note.trim() || 'Добавлено вручную',
        estimateTon: tonVal,
      });
      onStoreUpdate(res.store);
      setUsername('');
      setNote('');
      setEstimateTon('');
      const okMsg = `@${validHandle.value} добавлен в пачку.`;
      setStatusMsg(okMsg);
      showToast(okMsg, { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Не удалось добавить юз');
      setError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('pack:add');
      setBusy(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acquireLock('pack:bulk')) return;
    setError(null);
    setStatusMsg(null);
    if (!bulkText.trim()) {
      releaseLock('pack:bulk');
      const msg = 'Вставьте список юзов или CSV-строки для импорта.';
      setError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }
    setBusy(true);
    try {
      const res = await importPackBulk({
        rawText: bulkText,
        defaultCategory: bulkCategory,
      });
      onStoreUpdate(res.store);
      setBulkText('');
      setShowBulk(false);
      const okMsg = `Импортировано: ${res.addedCount} (дублей пропущено: ${res.skippedDuplicates}).`;
      setStatusMsg(okMsg);
      showToast(okMsg, { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Ошибка импорта');
      setError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('pack:bulk');
      setBusy(false);
    }
  };

  const handleDeletePack = async (id: string, displayValue: string) => {
    const key = `del-pack:${id}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      pack: store.pack.filter((p) => p.id !== id),
    });
    try {
      const r = await deletePackEntry(id);
      onStoreUpdate(r.store);
      showToast(`${displayValue} удалён из пачки`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось удалить юз'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleSkipCheck = async (targetUsername: string) => {
    const key = `skip:${targetUsername}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      checks: store.checks.map((c) =>
        c.username === targetUsername ? { ...c, skipped: true } : c,
      ),
    });
    try {
      const r = await skipUsernameCheck(targetUsername);
      onStoreUpdate(r.store);
      showToast(`@${targetUsername} пропущен`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось пропустить юзернейм'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleLockCheck = async (targetUsername: string) => {
    const key = `lock:${targetUsername}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      checks: store.checks.map((c) =>
        c.username === targetUsername ? { ...c, status: 'locked', skipped: true } : c,
      ),
    });
    try {
      const r = await lockUsernameCheck(targetUsername);
      onStoreUpdate(r.store);
      showToast(`@${targetUsername} добавлен в блок-лист`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось заблокировать юзернейм'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleDeleteSaved = async (targetUsername: string) => {
    const key = `del-saved:${targetUsername}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      saved: store.saved.filter((s) => s.username !== targetUsername),
    });
    try {
      const r = await deleteSavedUsername(targetUsername);
      onStoreUpdate(r.store);
      showToast(`@${targetUsername} удалён из сохранённых`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось удалить из сохранённых'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleRemoveWatch = async (targetUsername: string) => {
    const key = `del-watch:${targetUsername}`;
    if (!acquireLock(key)) return;
    const snapshot = store;
    onStoreUpdate({
      ...store,
      watchlist: (store.watchlist ?? []).filter((w) => w.username !== targetUsername),
    });
    try {
      const r = await removePanelWatchlist(targetUsername);
      onStoreUpdate(r.store);
      showToast(`@${targetUsername} убран из снайпера`, { kind: 'info' });
    } catch (err) {
      onStoreUpdate(snapshot);
      showToast(extractApiErrorMessage(err, 'Не удалось удалить из снайпера'), { kind: 'error' });
    } finally {
      releaseLock(key);
    }
  };

  const handleCheckWatchlistNow = async () => {
    if (!acquireLock('watch:checkall')) return;
    setBusy(true);
    setWatchError(null);
    setStatusMsg(null);
    try {
      const r = await checkPanelWatchlist();
      onStoreUpdate(r.store);
      const msg = `Проверено: ${r.checkedCount}, уведомлений: ${r.alertsCount}.`;
      setStatusMsg(msg);
      showToast(msg, { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Ошибка проверки снайпера');
      setWatchError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('watch:checkall');
      setBusy(false);
    }
  };

  const handleAddWatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acquireLock('watch:add')) return;
    setWatchError(null);
    setStatusMsg(null);
    const validHandle = validateUsernameQuery(watchInput);
    if (!validHandle.ok || !validHandle.value) {
      releaseLock('watch:add');
      const msg = validHandle.error || 'Укажите 5-буквенный @username';
      setWatchError(msg);
      showToast(msg, { kind: 'error' });
      return;
    }
    setBusy(true);
    try {
      const r = await addPanelWatchlist(`@${validHandle.value}`);
      onStoreUpdate(r.store);
      setWatchInput('');
      const msg = `@${r.entry.username} добавлен в снайпер.`;
      setStatusMsg(msg);
      showToast(msg, { kind: 'success' });
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Ошибка добавления в снайпер');
      setWatchError(msg);
      showToast(msg, { kind: 'error' });
    } finally {
      releaseLock('watch:add');
      setBusy(false);
    }
  };

  const statusLabel = (
    status: 'free' | 'taken' | 'fragment' | 'locked',
    skipped: boolean,
  ) => {
    if (status === 'locked')
      return { text: 'Блок в ТГ', cls: 'text-rose-600 dark:text-rose-400 font-semibold' };
    if (skipped)
      return { text: 'Пропущен', cls: 'text-[#6E6E73] dark:text-white/45' };
    if (status === 'free')
      return { text: 'Свободен', cls: 'text-emerald-700 dark:text-emerald-400 font-semibold' };
    if (status === 'fragment')
      return { text: 'Fragment', cls: 'text-amber-700 dark:text-amber-300 font-semibold' };
    return { text: 'Занят', cls: 'text-[#6E6E73] dark:text-white/55' };
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sub-view switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <AnimatedSegmentedControl
          layoutId="pack-subview-tabs"
          value={subView}
          onChange={setSubView}
          className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex"
          itemClassName="px-2 sm:px-3"
          items={[
            {
              id: 'pack',
              label: `Ручная пачка`,
              shortLabel: `Пачка`,
              badge: store.pack.length,
            },
            {
              id: 'checks',
              label: `История`,
              shortLabel: `Проверки`,
              badge: store.checks.length,
            },
            {
              id: 'saved',
              label: `Сохранённые`,
              shortLabel: `Сохр.`,
              badge: store.saved.length,
            },
            {
              id: 'watchlist',
              label: `Снайпер`,
              shortLabel: `Снайпер`,
              badge: (store.watchlist ?? []).length,
            },
          ]}
        />

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#6E6E73] dark:text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="pack-search" className="sr-only">
              Поиск по базе юзов
            </label>
            <input
              id="pack-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Фильтр по юзу…"
              className="mp-panel-input w-full min-h-[44px] text-base sm:text-sm pl-9 pr-3 py-2"
            />
          </div>
          <a
            href="/api/export/pack"
            download="gems-pack.txt"
            className="ios-btn mp-btn-secondary inline-flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold rounded-[14px] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Экспорт .txt
          </a>
        </div>
      </div>

      {subView === 'pack' && (
        <>
          <SpotlightSurface className="mp-panel-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white">
                  Добавить юзы в ручную пачку
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
                  Команда /find без аргумента ищет новые свободные 5-буквенные
                  юзы через Fragment и t.me, а /find &lt;запрос&gt; проверяет эту
                  пачку
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulk((v) => !v)}
                className="ios-btn mp-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-[12px] whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {showBulk ? 'Скрыть массовый импорт' : 'Массовый импорт / CSV'}
              </button>
            </div>

            <form
              onSubmit={handleAddSingle}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-3">
                <label
                  htmlFor="pack-username"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Юзернейм (@username)
                </label>
                <input
                  id="pack-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@belto"
                  className="mp-panel-input w-full text-base sm:text-sm px-3 py-2 min-h-[44px]"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="pack-category"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Категория
                </label>
                <input
                  id="pack-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="5-букв гем"
                  className="mp-panel-input w-full text-base sm:text-sm px-3 py-2 min-h-[44px]"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="pack-ton"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Оценка (TON)
                </label>
                <input
                  id="pack-ton"
                  type="number"
                  min="0"
                  value={estimateTon}
                  onChange={(e) => setEstimateTon(e.target.value)}
                  placeholder="14"
                  className="mp-panel-input w-full text-base sm:text-sm px-3 py-2 min-h-[44px] tabular-nums"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="pack-note"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                >
                  Заметка
                </label>
                <input
                  id="pack-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Комментарий в выдаче"
                  className="mp-panel-input w-full text-base sm:text-sm px-3 py-2 min-h-[44px]"
                />
              </div>

              <div className="md:col-span-2">
                <MagneticActionButton
                  type="submit"
                  disabled={busy}
                  className="mp-btn-primary w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] text-sm font-semibold rounded-[14px] whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Добавить
                </MagneticActionButton>
              </div>
            </form>

            {showBulk && (
              <form
                onSubmit={handleBulkImport}
                className="mt-5 pt-5 border-t border-black/[0.07] dark:border-white/[0.09] space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label
                      htmlFor="bulk-lines"
                      className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                    >
                      Список (формат: @юз | категория | заметка | TON или CSV
                      username;channel_id;link;estimate_ton)
                    </label>
                    <textarea
                      id="bulk-lines"
                      rows={4}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={'@flare | 5-букв | чистый | 85\n@bapab | 5-букв | палиндром | 20'}
                      className="mp-panel-input w-full text-xs font-mono px-3 py-2"
                    />
                  </div>
                  <div className="flex flex-col justify-between gap-3">
                    <div>
                      <label
                        htmlFor="bulk-cat"
                        className="block text-xs font-medium text-[#6E6E73] dark:text-white/70 mb-1"
                      >
                        Категория по умолчанию
                      </label>
                      <input
                        id="bulk-cat"
                        type="text"
                        value={bulkCategory}
                        onChange={(e) => setBulkCategory(e.target.value)}
                        className="mp-panel-input w-full text-sm px-3 py-2 min-h-[40px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="ios-btn mp-btn-primary px-4 py-2 min-h-[40px] text-sm font-semibold rounded-[14px] whitespace-nowrap"
                    >
                      Импортировать строки
                    </button>
                  </div>
                </div>
              </form>
            )}

            {error && (
              <p role="alert" className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
            {statusMsg && (
              <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {statusMsg}
              </p>
            )}
          </SpotlightSurface>

          <section className="mp-panel-card overflow-hidden">
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {filteredPack.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-[#6E6E73] dark:text-white/55">
                  В ручной пачке по вашему запросу ничего не найдено.
                </div>
              ) : (
                filteredPack.map((entry) => (
                  <div key={entry.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[#111113] dark:text-white truncate">
                          {entry.displayValue}
                        </span>
                        {typeof entry.estimateTon === 'number' && entry.estimateTon > 0 && (
                          <span className="font-mono text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] tabular-nums whitespace-nowrap">
                            {entry.estimateTon} TON
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6E6E73] dark:text-white/55">
                        {entry.category} · {entry.note}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={pendingKeys.has(`del-pack:${entry.id}`)}
                      onClick={() => void handleDeletePack(entry.id, entry.displayValue)}
                      aria-label={`Удалить ${entry.displayValue}`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10 shrink-0 transition-colors disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#6E6E73] dark:text-white/55">
                    <th className="py-3 px-5">Юзернейм</th>
                    <th className="py-3 px-4">Категория</th>
                    <th className="py-3 px-4">Заметка</th>
                    <th className="py-3 px-4 text-right">Оценка TON</th>
                    <th className="py-3 px-5 text-right">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                  {filteredPack.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 px-5 text-center text-[#6E6E73] dark:text-white/55"
                      >
                        В ручной пачке по вашему запросу ничего не найдено.
                      </td>
                    </tr>
                  ) : (
                    filteredPack.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 px-5 font-mono font-semibold text-[#111113] dark:text-white">
                          {entry.displayValue}
                        </td>
                        <td className="py-3 px-4 text-[#6E6E73] dark:text-white/70">
                          {entry.category}
                        </td>
                        <td className="py-3 px-4 text-[#6E6E73] dark:text-white/70">
                          {entry.note}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
                          {typeof entry.estimateTon === 'number' &&
                          entry.estimateTon > 0
                            ? `${entry.estimateTon} TON`
                            : '—'}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            disabled={pendingKeys.has(`del-pack:${entry.id}`)}
                            onClick={() => void handleDeletePack(entry.id, entry.displayValue)}
                            aria-label={`Удалить ${entry.displayValue}`}
                            className="inline-flex items-center justify-center p-2 text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[10px] hover:bg-rose-500/10 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'checks' && (
        <section className="mp-panel-card overflow-hidden">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {filteredChecks.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[#6E6E73] dark:text-white/55">
                История проверок пока пуста.
              </div>
            ) : (
              filteredChecks.map((row) => {
                const st = statusLabel(row.status, row.skipped);
                return (
                  <div key={row.username} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-sm text-[#111113] dark:text-white">
                        @{row.username}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs ${st.cls}`}>{st.text}</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#111113] dark:text-white/85">
                          {row.estimateTon} TON
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-[#6E6E73] dark:text-white/55">
                      {row.isWord ? 'Слово' : 'Сочетание'} · {row.note}
                    </div>
                    {row.status !== 'locked' && (
                      <div className="flex items-center gap-2 pt-1">
                        {!row.skipped && row.status === 'free' && (
                          <button
                            type="button"
                            disabled={pendingKeys.has(`skip:${row.username}`)}
                            onClick={() => void handleSkipCheck(row.username)}
                            className="ios-btn mp-btn-secondary px-3.5 min-h-[44px] text-xs font-semibold rounded-[12px] disabled:opacity-40"
                          >
                            Пропустить
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={pendingKeys.has(`lock:${row.username}`)}
                          onClick={() => void handleLockCheck(row.username)}
                          className="ios-btn px-3.5 min-h-[44px] text-xs font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/20 rounded-[12px] disabled:opacity-40"
                        >
                          Блок в ТГ
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#6E6E73] dark:text-white/55">
                  <th className="py-3 px-5">Юзернейм</th>
                  <th className="py-3 px-4">Тип</th>
                  <th className="py-3 px-4">Статус</th>
                  <th className="py-3 px-4">Результат</th>
                  <th className="py-3 px-4 text-right">Оценка TON</th>
                  <th className="py-3 px-5 text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                {filteredChecks.map((row) => {
                  const st = statusLabel(row.status, row.skipped);
                  return (
                    <tr
                      key={row.username}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-5 font-mono font-semibold text-[#111113] dark:text-white">
                        @{row.username}
                      </td>
                      <td className="py-3 px-4 text-[#6E6E73] dark:text-white/70">
                        {row.isWord ? 'Слово' : 'Сочетание'}
                      </td>
                      <td className={`py-3 px-4 text-xs ${st.cls}`}>{st.text}</td>
                      <td className="py-3 px-4 text-[#6E6E73] dark:text-white/70">
                        {row.note}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
                        {row.estimateTon} TON
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-3">
                          {!row.skipped && row.status === 'free' && (
                            <button
                              type="button"
                              disabled={pendingKeys.has(`skip:${row.username}`)}
                              onClick={() => void handleSkipCheck(row.username)}
                              className="text-xs font-medium text-[#6E6E73] dark:text-white/60 hover:text-[#111113] dark:hover:text-white hover:underline whitespace-nowrap disabled:opacity-40"
                            >
                              Пропустить
                            </button>
                          )}
                          {row.status !== 'locked' ? (
                            <button
                              type="button"
                              disabled={pendingKeys.has(`lock:${row.username}`)}
                              onClick={() => void handleLockCheck(row.username)}
                              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap disabled:opacity-40"
                            >
                              Блок в ТГ
                            </button>
                          ) : (
                            <span className="text-xs text-[#6E6E73] dark:text-white/40">
                              Исключён
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView === 'saved' && (
        <section className="mp-panel-card overflow-hidden">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {filteredSaved.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[#6E6E73] dark:text-white/55">
                Сохранённых юзов пока нет.
              </div>
            ) : (
              filteredSaved.map((row) => (
                <div
                  key={row.username}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-sm text-[#111113] dark:text-white">
                      @{row.username}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#6E6E73] dark:text-white/55 mt-0.5">
                      {row.estimateTon ? `${row.estimateTon} TON` : 'Сохранён'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={row.link}
                      target="_blank"
                      rel="noreferrer"
                      className="ios-btn mp-btn-secondary inline-flex items-center gap-1 px-3.5 min-h-[44px] text-xs font-semibold rounded-[12px] whitespace-nowrap"
                    >
                      t.me
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      disabled={pendingKeys.has(`del-saved:${row.username}`)}
                      onClick={() => void handleDeleteSaved(row.username)}
                      aria-label={`Удалить @${row.username} из сохранённых`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#6E6E73] dark:text-white/55">
                  <th className="py-3 px-5">Юзернейм</th>
                  <th className="py-3 px-4">Ссылка</th>
                  <th className="py-3 px-4 text-right">Оценка TON</th>
                  <th className="py-3 px-5 text-right">Удалить</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                {filteredSaved.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-10 px-5 text-center text-[#6E6E73] dark:text-white/55"
                    >
                      Сохранённых юзов пока нет.
                    </td>
                  </tr>
                ) : (
                  filteredSaved.map((row) => (
                    <tr
                      key={row.username}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-5 font-mono font-semibold text-[#111113] dark:text-white">
                        @{row.username}
                      </td>
                      <td className="py-3 px-4">
                        <a
                          href={row.link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#435BFF] dark:text-[#8E9FFF] hover:underline"
                        >
                          {row.link}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111113] dark:text-white/85">
                        {row.estimateTon ? `${row.estimateTon} TON` : '—'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          disabled={pendingKeys.has(`del-saved:${row.username}`)}
                          onClick={() => void handleDeleteSaved(row.username)}
                          aria-label={`Удалить @${row.username} из сохранённых`}
                          className="p-2 text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[10px] hover:bg-rose-500/10 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView === 'watchlist' && (
        <div className="space-y-4">
          <SpotlightSurface className="mp-panel-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="ios-title text-base font-bold text-[#111113] dark:text-white flex items-center gap-1.5">
                  <Crosshair className="w-4 h-4 text-[#536DFF]" />
                  Снайпер занятых юзов (/watch)
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-white/55 mt-0.5">
                  Отслеживает занятые 5-буквенные юзы в фоне и отправляет пуш, если юз освободится или появится на Fragment
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCheckWatchlistNow()}
                className="ios-btn mp-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-[12px] whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pendingKeys.has('watch:checkall') ? 'animate-spin' : ''}`} />
                Проверить все сейчас
              </button>
            </div>

            <form
              onSubmit={handleAddWatchSubmit}
              className="flex items-center gap-2"
            >
              <label htmlFor="watch-username" className="sr-only">
                5-буквенный юзернейм для слежки
              </label>
              <input
                id="watch-username"
                type="text"
                value={watchInput}
                onChange={(e) => {
                  setWatchInput(e.target.value);
                  if (watchError) setWatchError(null);
                }}
                aria-invalid={Boolean(watchError)}
                placeholder="@music или belto (ровно 5 букв)"
                className="mp-panel-input flex-1 min-w-0 min-h-[44px] text-base sm:text-sm font-mono px-3 py-2"
              />
              <MagneticActionButton
                type="submit"
                disabled={busy}
                className="mp-btn-primary inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-semibold rounded-[14px] disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Следить
              </MagneticActionButton>
            </form>

            {watchError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {watchError}
              </p>
            )}
            {statusMsg && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {statusMsg}
              </p>
            )}
          </SpotlightSurface>

          <section className="mp-panel-card overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {(store.watchlist ?? []).length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[#6E6E73] dark:text-white/55">
                Пока нет отслеживаемых юзернеймов. Добавьте занятый юз выше или через /watch в чате.
              </div>
            ) : (
              (store.watchlist ?? []).filter((item) => !q || item.username.toLowerCase().includes(q)).map((item) => {
                const stText =
                  item.lastStatus === 'free'
                    ? 'Свободен'
                    : item.lastStatus === 'fragment'
                      ? 'На Fragment'
                      : item.lastStatus === 'locked'
                        ? 'Блок ТГ'
                        : item.lastStatus === 'taken'
                          ? 'Занят'
                          : 'Ожидает';
                const stTone =
                  item.lastStatus === 'free'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : item.lastStatus === 'fragment'
                      ? 'text-[#7965FF]'
                      : item.lastStatus === 'locked'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#6E6E73] dark:text-white/60';
                return (
                  <div
                    key={item.id}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[#111113] dark:text-white">
                          @{item.username}
                        </span>
                        <span aria-hidden="true" className="text-black/25 dark:text-white/25">
                          ·
                        </span>
                        <span className={`text-xs font-semibold ${stTone}`}>
                          {stText}
                        </span>
                      </div>
                      <div className="text-xs text-[#6E6E73] dark:text-white/50 mt-0.5">
                        {item.lastCheckedAt
                          ? `Проверен: ${new Date(item.lastCheckedAt).toLocaleString('ru-RU')}`
                          : 'Ещё не проверялся'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={pendingKeys.has(`del-watch:${item.username}`)}
                      onClick={() => void handleRemoveWatch(item.username)}
                      aria-label={`Убрать @${item.username} из снайпера`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6E6E73] dark:text-white/45 hover:text-rose-500 rounded-[12px] hover:bg-rose-500/10 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}
