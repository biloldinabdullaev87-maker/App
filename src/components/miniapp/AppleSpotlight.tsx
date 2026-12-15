import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { isAbortError } from '../../api';
import { validateUsernameQuery } from '../../utils/reliability';
import {
  BorderBeam,
  IOS_EASE,
  IOS_SPRING,
  triggerTelegramHaptic,
} from './iosMotion';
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
  onSearch: (query: string, signal?: AbortSignal) => Promise<SpotlightResult | null>;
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
  const prefersReduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpotlightResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Capture trigger element before opening & reset cleanly on close
  useEffect(() => {
    if (open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      triggerTelegramHaptic('light');
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 90);
      return () => window.clearTimeout(timer);
    }

    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setLoading(false);
    setQuery('');
    setResult(null);
    setSearchError(null);
    setCopied(false);
    return undefined;
  }, [open]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Debounced auto-search with request cancellation
  useEffect(() => {
    if (!open) return;
    const rawTrimmed = query.trim().replace(/^@+/, '');
    if (!rawTrimmed) {
      activeAbortRef.current?.abort();
      setResult(null);
      setSearchError(null);
      setLoading(false);
      return;
    }

    if (rawTrimmed.length < 5) {
      activeAbortRef.current?.abort();
      setResult(null);
      setLoading(false);
      return;
    }

    const validation = validateUsernameQuery(query, lang === 'en' ? 'en' : 'ru');
    if (!validation.ok || !validation.value) {
      activeAbortRef.current?.abort();
      setResult(null);
      setLoading(false);
      setSearchError(validation.error || null);
      return;
    }

    const clean = validation.value;
    const timer = window.setTimeout(async () => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setLoading(true);
      setSearchError(null);
      try {
        const res = await onSearch(clean, controller.signal);
        if (controller.signal.aborted) return;
        setResult(res);
        if (res) {
          triggerTelegramHaptic('light');
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        setSearchError(err instanceof Error ? err.message : 'Search error');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 360);

    return () => window.clearTimeout(timer);
  }, [query, onSearch, open, lang]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateUsernameQuery(query, lang === 'en' ? 'en' : 'ru');
    if (!validation.ok || !validation.value) {
      setSearchError(validation.error || null);
      return;
    }
    const clean = validation.value;
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setLoading(true);
    setSearchError(null);
    try {
      const res = await onSearch(clean, controller.signal);
      if (controller.signal.aborted) return;
      setResult(res);
      if (res) triggerTelegramHaptic('medium');
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setSearchError(err instanceof Error ? err.message : 'Search error');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  const copyResultHandle = () => {
    if (!result) return;
    triggerTelegramHaptic('light');
    void navigator.clipboard?.writeText(`@${result.username}`);
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1400);
  };

  const statusLabel = (st: SpotlightResult['status']) => {
    if (st === 'free') return copy.statusFree;
    if (st === 'fragment') return copy.statusFragment;
    if (st === 'locked') return copy.statusLocked;
    return copy.statusTaken;
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <div className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-3.5 pb-6 overflow-y-auto no-scrollbar">
              {/* Backdrop with visionOS deep blur */}
              <Dialog.Overlay asChild forceMount>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: IOS_EASE }}
                  onClick={onClose}
                  className={`fixed inset-0 backdrop-blur-2xl ${
                    isDark ? 'bg-black/75' : 'bg-slate-900/35'
                  }`}
                />
              </Dialog.Overlay>

              {/* Spotlight Glass Container */}
              <Dialog.Content
                asChild
                forceMount
                onEscapeKeyDown={(e) => {
                  e.preventDefault();
                  onClose();
                }}
                onPointerDownOutside={(e) => {
                  e.preventDefault();
                  onClose();
                }}
                onOpenAutoFocus={(e) => {
                  e.preventDefault();
                  inputRef.current?.focus();
                }}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  previousFocusRef.current?.focus?.();
                }}
              >
                <motion.div
                  initial={
                    prefersReduced
                      ? { opacity: 0 }
                      : { opacity: 0, y: -14, scale: 0.97 }
                  }
                  animate={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 1, y: 0, scale: 1 }
                  }
                  exit={
                    prefersReduced
                      ? { opacity: 0 }
                      : { opacity: 0, y: -8, scale: 0.97 }
                  }
                  transition={{ duration: 0.16, ease: IOS_EASE }}
                  className={`relative z-10 w-full max-w-lg rounded-[28px] border shadow-[0_28px_80px_rgba(0,0,0,0.62)] overflow-hidden focus:outline-none ${
                    isDark
                      ? 'bg-[#121422]/86 border-white/[0.20] text-white backdrop-blur-[32px] saturate-[195%]'
                      : 'bg-white/90 border-white/95 text-[#111113] backdrop-blur-[32px] saturate-[190%]'
                  }`}
                >
                  <Dialog.Title className="sr-only">
                    Apple Spotlight User Search
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    Search Telegram handles and inspect Fragment status
                  </Dialog.Description>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/75 to-transparent opacity-80"
                  />
                  {/* Top Search Input Bar */}
                  <form
                    onSubmit={handleSubmit}
                    className={`p-3 sm:p-4 flex items-center gap-2 border-b ${
                      isDark ? 'border-white/[0.12]' : 'border-black/[0.07]'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        loading
                          ? 'text-[#536DFF]'
                          : isDark
                            ? 'text-white/60'
                            : 'text-black/55'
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
                          ? 'Search @username…'
                          : 'Поиск @username…'
                      }
                      className="ios-title flex-1 min-w-0 bg-transparent text-[15px] sm:text-lg font-semibold tracking-tight placeholder:font-normal placeholder:opacity-45 focus:outline-none"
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
                        className={`ios-btn w-11 h-11 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center shrink-0 ${
                          isDark
                            ? 'bg-white/10 text-white/75'
                            : 'bg-black/[0.06] text-black/75'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Close Spotlight"
                        className={`ios-btn px-3.5 min-h-[44px] text-xs font-semibold rounded-full ${subBtnCls}`}
                      >
                        {lang === 'en' ? 'Esc' : 'Закрыть'}
                      </button>
                    </Dialog.Close>
                  </form>

            {/* Content Body / Reveal Sequence */}
            <div className="p-4 sm:p-5 space-y-4">
              {!query && (
                <div className="py-6 text-center space-y-2.5">
                  <div
                    className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
                      isDark ? 'bg-white/[0.06] text-white/45' : 'bg-black/[0.05] text-black/50'
                    }`}
                  >
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className={`text-xs ${isDark ? 'text-white/60' : 'text-black/60'}`}>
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
                        className={`ios-pill ios-btn px-3.5 min-h-[44px] text-xs font-mono ${subBtnCls}`}
                      >
                        @{ex}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchError && (
                <div
                  role="alert"
                  className={`p-3 rounded-[16px] text-xs font-semibold border ${
                    isDark
                      ? 'bg-red-500/15 text-red-200 border-red-400/25'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {searchError}
                </div>
              )}

              <AnimatePresence mode="wait">
                {result && (
                  <motion.div
                    key={result.username}
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                    animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.24, ease: IOS_EASE }}
                    className={`rounded-[24px] p-4 sm:p-5 border relative overflow-hidden ${
                      isDark
                        ? 'bg-white/[0.05] border-white/[0.12]'
                        : 'bg-black/[0.03] border-black/[0.08]'
                    }`}
                  >
                    <BorderBeam
                      colorFrom={result.status === 'free' ? '#30D158' : '#536DFF'}
                      colorTo="#7965FF"
                      duration={10}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full opacity-30 bg-[radial-gradient(ellipse_at_center,_rgba(83,109,255,0.45),_transparent_70%)]"
                    />

                    <div className="relative z-10 space-y-4">
                      <div className="flex items-center gap-3.5">
                        <motion.div
                          initial={{ scale: 0.9 }}
                          animate={{ scale: 1 }}
                          transition={IOS_SPRING}
                          className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-black text-white shadow-lg shrink-0"
                          style={{
                            background:
                              result.status === 'free'
                                ? 'linear-gradient(135deg, #30D158, #536DFF)'
                                : result.status === 'fragment'
                                  ? 'linear-gradient(135deg, #7965FF, #A99BFF)'
                                  : 'linear-gradient(135deg, #536DFF, #111827)',
                          }}
                        >
                          {result.username.slice(0, 2).toUpperCase()}
                        </motion.div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="ios-title text-lg sm:text-xl font-bold truncate">
                              @{result.username}
                            </h4>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                result.status === 'free'
                                  ? isDark
                                    ? 'text-emerald-400'
                                    : 'text-emerald-700'
                                  : result.status === 'fragment'
                                    ? isDark
                                      ? 'text-[#B2A6FF]'
                                      : 'text-[#5B45E0]'
                                    : isDark
                                      ? 'text-white/75'
                                      : 'text-black/70'
                              }`}
                            >
                              {statusLabel(result.status)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-0.5 text-xs">
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                isDark ? 'text-emerald-400' : 'text-emerald-700'
                              }`}
                            >
                              ≈ {result.ton} TON
                            </span>
                            <span className={isDark ? 'text-white/40' : 'text-black/40'}>·</span>
                            <span className={isDark ? 'text-white/62' : 'text-black/62'}>
                              {result.username.length} {copy.lettersWord} ·{' '}
                              {result.isWord ? copy.realWordTag : copy.brandTag}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          isDark ? 'text-white/72' : 'text-black/72'
                        }`}
                      >
                        {result.note}
                      </p>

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
                          className={`ios-btn flex-1 min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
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
                          className={`ios-btn flex-1 min-h-[44px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${subBtnCls}`}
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
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
