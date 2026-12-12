import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Ban,
  Bookmark,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { IOS_EASE, IOS_SPRING, triggerTelegramHaptic } from './iosMotion';
import type { getMiniAppCopy } from './miniAppCopy';
import type { BotLang } from '../../bot/types';

export interface SpotlightResult {
  username: string;
  ton: number;
  isWord: boolean;
  status: 'free' | 'taken' | 'fragment' | 'locked';
  note: string;
}

interface AppleSpotlightProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  onSearch: (query: string) => Promise<SpotlightResult | null>;
  onSave: (username: string) => void;
  onWatch: (username: string) => void;
  onLock: (username: string) => void;
  onShareStory: (lot: { username: string; ton: number; note: string }) => void;
  primaryBtnCls: string;
  subBtnCls: string;
  positiveBtnCls: string;
  dangerBtnCls: string;
  lang: BotLang;
  copy: ReturnType<typeof getMiniAppCopy>;
}

export function AppleSpotlight({
  open,
  onClose,
  isDark,
  onSearch,
  onSave,
  onWatch,
  onLock,
  onShareStory,
  primaryBtnCls,
  subBtnCls,
  positiveBtnCls,
  dangerBtnCls,
  lang,
  copy,
}: AppleSpotlightProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpotlightResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Auto focus input on open
  useEffect(() => {
    if (!open) {
      setQuery('');
      setResult(null);
      setSearchError(null);
      return;
    }
    triggerTelegramHaptic('light');
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 120);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Debounced auto-search
  useEffect(() => {
    const clean = query.trim().replace(/^@+/, '').toLowerCase();
    if (!clean) {
      setResult(null);
      setSearchError(null);
      return;
    }
    if (clean.length < 5) {
      setResult(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchError(null);
      try {
        const res = await onSearch(clean);
        setResult(res);
        if (res) {
          triggerTelegramHaptic('light');
        }
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'Search error');
      } finally {
        setLoading(false);
      }
    }, 380);

    return () => clearTimeout(timer);
  }, [query, onSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim().replace(/^@+/, '').toLowerCase();
    if (!clean || clean.length < 5) return;
    setLoading(true);
    setSearchError(null);
    try {
      const res = await onSearch(clean);
      setResult(res);
      if (res) triggerTelegramHaptic('medium');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search error');
    } finally {
      setLoading(false);
    }
  };

  const copyResultHandle = () => {
    if (!result) return;
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(`@${result.username}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const statusLabel = (st: SpotlightResult['status']) => {
    if (st === 'free') return copy.statusFree;
    if (st === 'fragment') return copy.statusFragment;
    if (st === 'locked') return copy.statusLocked;
    return copy.statusTaken;
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-3.5 pb-6 overflow-y-auto no-scrollbar"
          role="dialog"
          aria-modal="true"
          aria-label="Apple Spotlight User Search"
        >
          {/* Backdrop with visionOS deep blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: IOS_EASE }}
            onClick={onClose}
            className={`fixed inset-0 backdrop-blur-2xl ${
              isDark ? 'bg-black/75' : 'bg-slate-900/35'
            }`}
          />

          {/* Spotlight Glass Container */}
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -16, scale: 0.96, filter: 'blur(8px)' }}
            transition={{ duration: 0.36, ease: IOS_EASE }}
            className={`relative z-10 w-full max-w-lg rounded-[28px] border shadow-[0_32px_90px_rgba(0,0,0,0.8)] overflow-hidden transition-all ${
              isDark
                ? 'bg-[#121217]/85 border-white/[0.18] text-white backdrop-blur-[40px] saturate-[200%]'
                : 'bg-white/88 border-black/[0.1] text-black backdrop-blur-[40px] saturate-[200%]'
            }`}
          >
            {/* Top Search Input Bar */}
            <form
              onSubmit={handleSubmit}
              className={`p-3.5 sm:p-4 flex items-center gap-3 border-b ${
                isDark ? 'border-white/[0.1]' : 'border-black/[0.07]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  loading
                    ? 'text-[#536DFF]'
                    : isDark
                      ? 'text-white/60'
                      : 'text-black/50'
                }`}
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
              </div>

              <input
                ref={inputRef}
                type="text"
                value={query}
                maxLength={16}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Spotlight search: @username, word…'
                    : 'Spotlight поиск: @username, слово…'
                }
                className="ios-title flex-1 min-w-0 bg-transparent text-base sm:text-lg font-semibold tracking-tight placeholder:font-normal placeholder:opacity-40 focus:outline-none"
              />

              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResult(null);
                    setSearchError(null);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear"
                  className={`ios-btn w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-white/10 text-white/70' : 'bg-black/6 text-black/60'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Spotlight"
                className={`ios-btn px-2.5 py-1 text-xs font-semibold rounded-full ${subBtnCls}`}
              >
                {lang === 'en' ? 'Esc' : 'Закрыть'}
              </button>
            </form>

            {/* Content Body / Reveal Sequence */}
            <div className="p-4 sm:p-5 space-y-4">
              {/* If no query yet, show subtle Apple prompt */}
              {!query && (
                <div className="py-6 text-center space-y-2">
                  <div
                    className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
                      isDark ? 'bg-white/[0.06] text-white/40' : 'bg-black/[0.04] text-black/40'
                    }`}
                  >
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className={`text-xs ${isDark ? 'text-white/50' : 'text-black/50'}`}>
                    {lang === 'en'
                      ? 'Type any 5–8 letter handle to reveal live valuation & Fragment status'
                      : 'Введите от 5 до 8 букв для мгновенной оценки и статуса в Fragment'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                    {['belto', 'aurora', 'nexus', 'tonpay'].map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setQuery(ex)}
                        className={`ios-pill ios-btn px-2.5 py-1 text-[11px] font-mono ${subBtnCls}`}
                      >
                        @{ex}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Error message */}
              {searchError && (
                <div
                  className={`p-3 rounded-[16px] text-xs font-semibold border ${
                    isDark
                      ? 'bg-red-500/15 text-red-200 border-red-400/25'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {searchError}
                </div>
              )}

              {/* CINEMATIC USER REVEAL CARD */}
              <AnimatePresence mode="wait">
                {result && (
                  <motion.div
                    key={result.username}
                    initial={{ opacity: 0, scale: 0.94, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, scale: 0.95, filter: 'blur(6px)' }}
                    transition={{ duration: 0.35, ease: IOS_EASE }}
                    className={`rounded-[24px] p-4 sm:p-5 border relative overflow-hidden ${
                      isDark
                        ? 'bg-white/[0.05] border-white/[0.14] shadow-[0_16px_40px_rgba(0,0,0,0.5)]'
                        : 'bg-black/[0.03] border-black/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.06)]'
                    }`}
                  >
                    {/* Ambient subtle highlight orb */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full blur-2xl opacity-25 bg-[radial-gradient(ellipse_at_center,_#536DFF,_transparent_70%)]"
                    />

                    <div className="relative z-10 space-y-4">
                      {/* Avatar + Main info */}
                      <div className="flex items-center gap-3.5">
                        <motion.div
                          initial={{ scale: 0.86 }}
                          animate={{ scale: 1 }}
                          transition={IOS_SPRING}
                          className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-black text-white shadow-lg shrink-0"
                          style={{
                            background:
                              result.status === 'free'
                                ? 'linear-gradient(135deg, #30D158, #0A84FF)'
                                : result.status === 'fragment'
                                  ? 'linear-gradient(135deg, #7965FF, #BF5AF2)'
                                  : 'linear-gradient(135deg, #536DFF, #111827)',
                          }}
                        >
                          {result.username.slice(0, 2).toUpperCase()}
                        </motion.div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="ios-title text-lg sm:text-xl font-bold truncate">
                              @{result.username}
                            </h4>
                            <span
                              className={`ios-pill px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider border ${
                                result.status === 'free'
                                  ? isDark
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : result.status === 'fragment'
                                    ? isDark
                                      ? 'bg-purple-500/20 text-purple-300 border-purple-400/30'
                                      : 'bg-purple-50 text-purple-800 border-purple-300'
                                    : isDark
                                      ? 'bg-white/10 text-white/80 border-white/15'
                                      : 'bg-black/6 text-black/70 border-black/10'
                              }`}
                            >
                              {statusLabel(result.status)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-0.5 text-xs">
                            <span className="font-mono font-bold text-emerald-400 tabular-nums">
                              ≈ {result.ton} TON
                            </span>
                            <span className={isDark ? 'text-white/40' : 'text-black/40'}>·</span>
                            <span className={isDark ? 'text-white/60' : 'text-black/60'}>
                              {result.username.length} {copy.lettersWord} ·{' '}
                              {result.isWord ? copy.realWordTag : copy.brandTag}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Note */}
                      <p
                        className={`text-xs leading-relaxed ${
                          isDark ? 'text-white/70' : 'text-black/70'
                        }`}
                      >
                        {result.note}
                      </p>

                      {/* Actions */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {result.status === 'free' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSave(result.username);
                                onClose();
                              }}
                              className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${positiveBtnCls}`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              {copy.saveBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onShareStory({
                                  username: result.username,
                                  ton: result.ton,
                                  note: result.note,
                                });
                                onClose();
                              }}
                              className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${primaryBtnCls}`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Stories
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onWatch(result.username);
                                onClose();
                              }}
                              className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${primaryBtnCls}`}
                            >
                              <Crosshair className="w-3.5 h-3.5" />
                              {copy.watchBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onLock(result.username);
                                onClose();
                              }}
                              className={`ios-btn min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${dangerBtnCls}`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              {copy.lockTgBtn}
                            </button>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={copyResultHandle}
                          className={`ios-btn flex-1 min-h-[40px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                        >
                          {copied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              {copy.copiedBtn}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              {copy.copyBtn}
                            </>
                          )}
                        </button>
                        <a
                          href={
                            result.status === 'fragment'
                              ? `https://fragment.com/username/${result.username}`
                              : `https://t.me/${result.username}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className={`ios-btn flex-1 min-h-[40px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
                        >
                          {result.status === 'fragment' ? 'Fragment' : 't.me'}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
