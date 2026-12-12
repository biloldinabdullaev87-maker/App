import { useState } from 'react';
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
  importPackBulk,
  lockUsernameCheck,
  removePanelWatchlist,
  skipUsernameCheck,
} from '../api';
import type { BotStoreData } from '../bot/types';

interface Props {
  store: BotStoreData;
  onStoreUpdate: (next: BotStoreData) => void;
}

type SubView = 'pack' | 'checks' | 'saved' | 'watchlist';

export function PackManager({ store, onStoreUpdate }: Props) {
  const [subView, setSubView] = useState<SubView>('pack');
  const [watchInput, setWatchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [username, setUsername] = useState('');
  const [category, setCategory] = useState('5-букв сочетание');
  const [note, setNote] = useState('');
  const [estimateTon, setEstimateTon] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState('Импорт пачки');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const q = searchTerm.trim().toLowerCase();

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
    setError(null);
    setStatusMsg(null);
    if (!username.trim()) {
      setError('Укажите @username для добавления в пачку.');
      return;
    }
    setBusy(true);
    try {
      const tonVal = estimateTon.trim() ? Number(estimateTon) : null;
      const res = await addPackEntry({
        username: username.trim(),
        category: category.trim() || 'Основная пачка',
        note: note.trim() || 'Добавлено вручную',
        estimateTon: tonVal && Number.isFinite(tonVal) ? tonVal : null,
      });
      onStoreUpdate(res.store);
      setUsername('');
      setNote('');
      setEstimateTon('');
      setStatusMsg('Юз добавлен в пачку.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить юз');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    if (!bulkText.trim()) {
      setError('Вставьте список юзов или CSV-строки для импорта.');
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
      setStatusMsg(
        `Импортировано: ${res.addedCount} (дублей пропущено: ${res.skippedDuplicates}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка импорта');
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (
    status: 'free' | 'taken' | 'fragment' | 'locked',
    skipped: boolean,
  ) => {
    if (status === 'locked') return { text: 'Блок в ТГ', cls: 'text-red-600 font-medium' };
    if (skipped) return { text: 'Пропущен', cls: 'text-slate-400' };
    if (status === 'free') return { text: 'Свободен', cls: 'text-emerald-700 font-medium' };
    if (status === 'fragment') return { text: 'Fragment', cls: 'text-amber-700 font-medium' };
    return { text: 'Занят', cls: 'text-slate-500' };
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Sub-view switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Разделы базы юзов"
          className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'pack'}
            onClick={() => setSubView('pack')}
            className={`px-2 sm:px-3 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
              subView === 'pack'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Пачка ({store.pack.length})</span>
            <span className="hidden sm:inline">Ручная пачка ({store.pack.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'checks'}
            onClick={() => setSubView('checks')}
            className={`px-2 sm:px-3 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
              subView === 'checks'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Проверок ({store.checks.length})</span>
            <span className="hidden sm:inline">История ({store.checks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'saved'}
            onClick={() => setSubView('saved')}
            className={`px-2 sm:px-3 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
              subView === 'saved'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Сохр. ({store.saved.length})</span>
            <span className="hidden sm:inline">Сохранённые ({store.saved.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'watchlist'}
            onClick={() => setSubView('watchlist')}
            className={`px-2 sm:px-3 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
              subView === 'watchlist'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Снайпер ({(store.watchlist ?? []).length})</span>
            <span className="hidden sm:inline">Снайпер ({(store.watchlist ?? []).length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="pack-search" className="sr-only">
              Поиск по базе юзов
            </label>
            <input
              id="pack-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Фильтр по юзу…"
              className="w-full min-h-[40px] text-base sm:text-sm pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <a
            href="/api/export/pack"
            download="gems-pack.txt"
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Экспорт .txt
          </a>
        </div>
      </div>

      {subView === 'pack' && (
        <>
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Добавить юзы в ручную пачку
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Команда /find без аргумента ищет новые свободные 5-буквенные
                  юзы через Fragment и t.me, а /find &lt;запрос&gt; проверяет эту
                  пачку
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulk((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Юзернейм (@username)
                </label>
                <input
                  id="pack-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@belto"
                  className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="pack-category"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Категория
                </label>
                <input
                  id="pack-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="5-букв гем"
                  className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="pack-ton"
                  className="block text-xs font-medium text-slate-700 mb-1"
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
                  className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white tabular-nums"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="pack-note"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Заметка
                </label>
                <input
                  id="pack-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Комментарий в выдаче"
                  className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Добавить
                </button>
              </div>
            </form>

            {showBulk && (
              <form
                onSubmit={handleBulkImport}
                className="mt-5 pt-5 border-t border-slate-200 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label
                      htmlFor="bulk-lines"
                      className="block text-xs font-medium text-slate-700 mb-1"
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
                      className="w-full text-xs font-mono px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>
                  <div className="flex flex-col justify-between gap-3">
                    <div>
                      <label
                        htmlFor="bulk-cat"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Категория по умолчанию
                      </label>
                      <input
                        id="bulk-cat"
                        type="text"
                        value={bulkCategory}
                        onChange={(e) => setBulkCategory(e.target.value)}
                        className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
                    >
                      Импортировать строки
                    </button>
                  </div>
                </div>
              </form>
            )}

            {error && (
              <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            {statusMsg && (
              <p className="mt-3 text-xs font-medium text-emerald-700">
                {statusMsg}
              </p>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredPack.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-slate-500">
                  В ручной пачке по вашему запросу ничего не найдено.
                </div>
              ) : (
                filteredPack.map((entry) => (
                  <div key={entry.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-slate-900 truncate">
                          {entry.displayValue}
                        </span>
                        {typeof entry.estimateTon === 'number' && entry.estimateTon > 0 && (
                          <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                            {entry.estimateTon} TON
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {entry.category} · {entry.note}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deletePackEntry(entry.id).then((r) =>
                          onStoreUpdate(r.store),
                        )
                      }
                      aria-label={`Удалить ${entry.displayValue}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 shrink-0"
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
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">Юзернейм</th>
                    <th className="py-2.5 px-4">Категория</th>
                    <th className="py-2.5 px-4">Заметка</th>
                    <th className="py-2.5 px-4 text-right">Оценка TON</th>
                    <th className="py-2.5 px-5 text-right">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredPack.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 px-5 text-center text-slate-500"
                      >
                        В ручной пачке по вашему запросу ничего не найдено.
                      </td>
                    </tr>
                  ) : (
                    filteredPack.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-2.5 px-5 font-mono font-medium text-slate-900">
                          {entry.displayValue}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {entry.category}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {entry.note}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                          {typeof entry.estimateTon === 'number' &&
                          entry.estimateTon > 0
                            ? `${entry.estimateTon} TON`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void deletePackEntry(entry.id).then((r) =>
                                onStoreUpdate(r.store),
                              )
                            }
                            aria-label={`Удалить ${entry.displayValue}`}
                            className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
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
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredChecks.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-slate-500">
                История проверок пока пуста.
              </div>
            ) : (
              filteredChecks.map((row) => {
                const st = statusLabel(row.status, row.skipped);
                return (
                  <div key={row.username} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-sm text-slate-900">
                        @{row.username}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs ${st.cls}`}>{st.text}</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                          {row.estimateTon} TON
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-500">
                      {row.isWord ? 'Слово' : 'Сочетание'} · {row.note}
                    </div>
                    {row.status !== 'locked' && (
                      <div className="flex items-center gap-2 pt-1">
                        {!row.skipped && row.status === 'free' && (
                          <button
                            type="button"
                            onClick={() =>
                              void skipUsernameCheck(row.username).then((r) =>
                                onStoreUpdate(r.store),
                              )
                            }
                            className="px-3 min-h-[36px] text-xs font-medium bg-slate-100 text-slate-700 rounded-lg"
                          >
                            Пропустить
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void lockUsernameCheck(row.username).then((r) =>
                              onStoreUpdate(r.store),
                            )
                          }
                          className="px-3 min-h-[36px] text-xs font-medium bg-red-50 text-red-600 rounded-lg"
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
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Юзернейм</th>
                  <th className="py-2.5 px-4">Тип</th>
                  <th className="py-2.5 px-4">Статус</th>
                  <th className="py-2.5 px-4">Результат</th>
                  <th className="py-2.5 px-4 text-right">Оценка TON</th>
                  <th className="py-2.5 px-5 text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredChecks.map((row) => {
                  const st = statusLabel(row.status, row.skipped);
                  return (
                    <tr key={row.username} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-5 font-mono font-medium text-slate-900">
                        @{row.username}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {row.isWord ? 'Слово' : 'Сочетание'}
                      </td>
                      <td className={`py-2.5 px-4 text-xs ${st.cls}`}>
                        {st.text}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{row.note}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {row.estimateTon} TON
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        <div className="inline-flex items-center gap-3">
                          {!row.skipped && row.status === 'free' && (
                            <button
                              type="button"
                              onClick={() =>
                                void skipUsernameCheck(row.username).then((r) =>
                                  onStoreUpdate(r.store),
                                )
                              }
                              className="text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline whitespace-nowrap"
                            >
                              Пропустить
                            </button>
                          )}
                          {row.status !== 'locked' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void lockUsernameCheck(row.username).then((r) =>
                                  onStoreUpdate(r.store),
                                )
                              }
                              className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
                            >
                              Блок в ТГ
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Исключён</span>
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
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredSaved.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-slate-500">
                Сохранённых юзов пока нет.
              </div>
            ) : (
              filteredSaved.map((row) => (
                <div
                  key={row.username}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-sm text-slate-900">
                      @{row.username}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                      {row.estimateTon ? `${row.estimateTon} TON` : 'Сохранён'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={row.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 min-h-[38px] text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg whitespace-nowrap"
                    >
                      t.me
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteSavedUsername(row.username).then((r) =>
                          onStoreUpdate(r.store),
                        )
                      }
                      aria-label={`Удалить @${row.username} из сохранённых`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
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
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Юзернейм</th>
                  <th className="py-2.5 px-4">Ссылка</th>
                  <th className="py-2.5 px-4 text-right">Оценка TON</th>
                  <th className="py-2.5 px-5 text-right">Удалить</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSaved.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-10 px-5 text-center text-slate-500"
                    >
                      Сохранённых юзов пока нет.
                    </td>
                  </tr>
                ) : (
                  filteredSaved.map((row) => (
                    <tr key={row.username} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-5 font-mono font-medium text-slate-900">
                        @{row.username}
                      </td>
                      <td className="py-2.5 px-4">
                        <a
                          href={row.link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                        >
                          {row.link}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {row.estimateTon ? `${row.estimateTon} TON` : '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void deleteSavedUsername(row.username).then((r) =>
                              onStoreUpdate(r.store),
                            )
                          }
                          aria-label={`Удалить @${row.username} из сохранённых`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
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
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                  <Crosshair className="w-4 h-4 text-blue-700" />
                  Снайпер занятых юзов (/watch)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Отслеживает занятые 5-буквенные юзы в фоне и отправляет пуш, если юз освободится или появится на Fragment
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setError(null);
                  setStatusMsg(null);
                  void checkPanelWatchlist()
                    .then((r) => {
                      onStoreUpdate(r.store);
                      setStatusMsg(
                        `Проверено: ${r.checkedCount}, уведомлений: ${r.alertsCount}.`,
                      );
                    })
                    .catch((e) =>
                      setError(e instanceof Error ? e.message : 'Ошибка проверки'),
                    )
                    .finally(() => setBusy(false));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Проверить все сейчас
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!watchInput.trim()) return;
                setBusy(true);
                setError(null);
                setStatusMsg(null);
                void addPanelWatchlist(watchInput.trim())
                  .then((r) => {
                    onStoreUpdate(r.store);
                    setWatchInput('');
                    setStatusMsg(`@${r.entry.username} добавлен в снайпер.`);
                  })
                  .catch((err) =>
                    setError(
                      err instanceof Error ? err.message : 'Ошибка добавления',
                    ),
                  )
                  .finally(() => setBusy(false));
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor="watch-username" className="sr-only">
                5-буквенный юзернейм для слежки
              </label>
              <input
                id="watch-username"
                type="text"
                value={watchInput}
                onChange={(e) => setWatchInput(e.target.value)}
                placeholder="@music или belto (ровно 5 букв)"
                className="flex-1 min-w-0 min-h-[42px] text-sm font-mono px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
              <button
                type="submit"
                disabled={busy || !watchInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Следить
              </button>
            </form>

            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            {statusMsg && (
              <p className="text-xs font-medium text-emerald-700">{statusMsg}</p>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
            {(store.watchlist ?? []).length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-slate-500">
                Пока нет отслеживаемых юзернеймов. Добавьте занятый юз выше или через /watch в чате.
              </div>
            ) : (
              (store.watchlist ?? []).map((item) => {
                const stText =
                  item.lastStatus === 'free'
                    ? '🟢 Свободен!'
                    : item.lastStatus === 'fragment'
                      ? '🟣 На Fragment'
                      : item.lastStatus === 'locked'
                        ? '⛔ Блок ТГ'
                        : item.lastStatus === 'taken'
                          ? '🔴 Занят'
                          : '⏳ Ожидает';
                return (
                  <div
                    key={item.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-slate-900">
                          @{item.username}
                        </span>
                        <span className="text-xs font-medium text-slate-600">
                          {stText}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {item.lastCheckedAt
                          ? `Проверен: ${new Date(item.lastCheckedAt).toLocaleString('ru-RU')}`
                          : 'Ещё не проверялся'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void removePanelWatchlist(item.username).then((r) =>
                          onStoreUpdate(r.store),
                        )
                      }
                      aria-label={`Убрать @${item.username} из снайпера`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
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
